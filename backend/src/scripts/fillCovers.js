// Rellena la portada (cover_url) de los libros que no tienen, buscándola en Open Library
// (petición del usuario del 2026-10-26). Por defecto solo simula y muestra qué portada encontró
// para cada libro; --apply la guarda con una entrada de auditoría por libro. Nunca toca un libro
// que ya tenga portada. Uso: npm run covers:fill [-- --apply] [-- --limit 20]
//
// Búsqueda en tres niveles, de más a menos segura:
//   1. ISBN real: la portada de esa edición, si Open Library la tiene.
//   2. Título y autor: el primer resultado con portada cuyo título empieza igual.
//   3. Búsqueda libre «título autor»: el primer resultado con portada del mismo autor. Recupera las
//      traducciones, que Open Library suele tener con el título original (Neuromante → Neuromancer)
import dns from 'node:dns';
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import { Author } from '../models/Author.js';
import { Book } from '../models/Book.js';
import { record } from '../services/auditService.js';
import { isAllowedCoverUrl } from '../utils/contentSecurityPolicy.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';
import { isValidIsbn } from '../utils/isbn.js';

const SEARCH_URL = 'https://openlibrary.org/search.json';
const COVERS = 'https://covers.openlibrary.org/b';
// Open Library pide identificarse y no saturar su API
const USER_AGENT = 'Bookia/2 (proyecto escolar del TecNM Huauchinango)';
const DEFAULT_DELAY_MS = 350;
// Sin portada: el campo no existe, es null o está vacío (sanitizeFilter exige marcar el operador)
// ni una imagen subida (V3)
const noCover = () => ({ cover_url: mongoose.trusted({ $in: [null, ''] }), cover_file_id: null });

/** Texto comparable: sin tildes, en minúsculas y solo con letras, números y espacios. */
export const normalizeText = (text = '') =>
  String(text)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** ISBN de una edición real. Los de ejemplo del catálogo de demostración empiezan por 979-0. */
export const isRealIsbn = (isbn) => Boolean(isbn) && isValidIsbn(isbn) && !isbn.startsWith('9790');

export const coverById = (coverId) => `${COVERS}/id/${coverId}-M.jpg`;
export const coverByIsbn = (isbn) => `${COVERS}/isbn/${isbn}-M.jpg`;

/** Nivel 2: el primer resultado con portada cuyo título empieza igual (12 caracteres). */
export function pickByTitle(docs, title) {
  const prefix = normalizeText(title).slice(0, 12);
  return docs.find((doc) => doc.cover_i && normalizeText(doc.title).startsWith(prefix)) ?? null;
}

/** Nivel 3: el primer resultado con portada en el que figura el apellido del autor. */
export function pickByAuthor(docs, authorName) {
  const surname = normalizeText(authorName).split(' ').pop();
  if (!surname) return null;
  return (
    docs.find(
      (doc) =>
        doc.cover_i &&
        (doc.author_name ?? []).some((name) => normalizeText(name).includes(surname)),
    ) ?? null
  );
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Peticiones a Open Library con su identificación y una pausa antes de cada una. */
export function openLibraryClient({ fetchImpl = fetch, delayMs = DEFAULT_DELAY_MS } = {}) {
  const headers = { 'User-Agent': USER_AGENT };
  return {
    async search(params) {
      await wait(delayMs);
      const query = new URLSearchParams({
        ...params,
        fields: 'title,author_name,cover_i',
        limit: '5',
      });
      const response = await fetchImpl(`${SEARCH_URL}?${query}`, { headers });
      if (!response.ok) throw new Error(`Open Library respondió ${response.status}`);
      return (await response.json()).docs ?? [];
    },
    /** ¿Tiene Open Library portada para ese ISBN? Con default=false responde 404 si no la tiene. */
    async hasIsbnCover(isbn) {
      await wait(delayMs);
      const response = await fetchImpl(`${coverByIsbn(isbn)}?default=false`, {
        method: 'HEAD',
        headers,
        redirect: 'manual',
      });
      return response.status === 200 || (response.status >= 300 && response.status < 400);
    },
  };
}

/** Busca la portada de un libro. Devuelve {url, via, match} o null si no hay ninguna fiable. */
export async function findCover(book, authorName, client) {
  if (isRealIsbn(book.isbn) && (await client.hasIsbnCover(book.isbn))) {
    return { url: coverByIsbn(book.isbn), via: 'isbn', match: book.isbn };
  }
  const byTitle = pickByTitle(
    await client.search({ title: book.title, author: authorName ?? '' }),
    book.title,
  );
  if (byTitle) return { url: coverById(byTitle.cover_i), via: 'titulo', match: byTitle.title };
  if (!authorName) return null;
  const byAuthor = pickByAuthor(
    await client.search({ q: `${book.title} ${authorName}` }),
    authorName,
  );
  if (byAuthor) return { url: coverById(byAuthor.cover_i), via: 'autor', match: byAuthor.title };
  return null;
}

/** Recorre los libros sin portada; con apply, guarda cada una y la audita. */
export async function fillCovers({
  apply = false,
  limit = 0,
  client = openLibraryClient(),
  log = console.info,
} = {}) {
  const query = Book.find(noCover(), { title: 1, isbn: 1, author_ids: 1 }).sort({
    title_search: 1,
  });
  if (limit) query.limit(limit);
  const books = await query.lean();
  const report = {
    revisados: books.length,
    encontradas: 0,
    guardadas: 0,
    por_via: {},
    sin_portada: [],
  };

  for (const book of books) {
    const author = await Author.findById(book.author_ids?.[0], { name: 1 }).lean();
    let cover = null;
    try {
      cover = await findCover(book, author?.name, client);
    } catch (error) {
      log(`! ${book.title}: ${error.message}`);
    }
    // Solo portadas de los dominios que admite la API y la CSP (COVER_HOSTS)
    if (!cover || !isAllowedCoverUrl(cover.url, ENV.COVER_HOSTS)) {
      report.sin_portada.push(book.title);
      log(`✗ ${book.title}`);
      continue;
    }
    report.encontradas += 1;
    report.por_via[cover.via] = (report.por_via[cover.via] ?? 0) + 1;
    log(`✓ ${book.title} → «${cover.match}» (${cover.via})`);
    if (!apply) continue;
    const result = await Book.updateOne(
      { _id: book._id, ...noCover() },
      { $set: { cover_url: cover.url } },
    );
    if (result.modifiedCount === 0) continue;
    await record({
      userId: null,
      action: 'update',
      entityType: 'book',
      entityId: book._id,
      entityLabel: `${book.title} (portada de Open Library)`,
      before: { cover_url: null },
      after: { cover_url: cover.url },
    });
    report.guardadas += 1;
  }
  return report;
}

/** --apply escribe; --limit N revisa solo los N primeros (para probar). */
export function parseArgs(argv) {
  const limitIndex = argv.indexOf('--limit');
  const limit = limitIndex >= 0 ? Number.parseInt(argv[limitIndex + 1], 10) : 0;
  if (limitIndex >= 0 && !(limit > 0)) throw new Error('--limit necesita un número mayor que 0');
  return { apply: argv.includes('--apply'), limit, force: argv.includes('--force') };
}

async function main() {
  const { apply, limit, force } = parseArgs(process.argv.slice(2));
  if (ENV.NODE_ENV === 'production' && !force) {
    throw new Error('covers:fill no se ejecuta con NODE_ENV=production sin --force');
  }
  // La API de Open Library a veces no responde por IPv6 desde Windows
  dns.setDefaultResultOrder('ipv4first');
  await connectDb(undefined, { autoSync: false });
  console.info(`Conectado a ${describeConnection()} · modo: ${apply ? 'apply' : 'simulación'}`);
  const report = await fillCovers({ apply, limit });
  console.info(JSON.stringify(report, null, 2));
  if (!apply)
    console.info('Simulación: no se ha escrito nada. Usa --apply para guardar las portadas.');
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`covers:fill ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
