// Datos de demostración idempotentes: busca cada registro por su clave natural y solo lo crea
// si no existe, así que ejecutarlo varias veces nunca duplica nada ni pisa cambios manuales.
// Requiere haber ejecutado antes `npm run seed` (géneros e índices).
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import { Author, Book, Genre, Publisher, Store, StoreBook } from '../models/index.js';
import { buildAuthorSearch } from '../services/bookRefsService.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { CATALOG_AUTHORS, CATALOG_BOOKS, CATALOG_INVENTORY } from './demoCatalog.js';
import { refreshBookOffers } from '../services/offerStatsService.js';
import { seedDemoAccounts } from './demoAccounts.js';
import { seedDemoCommunity } from './demoCommunity.js';
import {
  DEMO_AUTHORS,
  DEMO_BOOKS,
  DEMO_BOOKS_WITHOUT_ISBN,
  DEMO_COVERS,
  DEMO_INVENTORY,
  DEMO_LOCAL_AUTHOR,
  DEMO_PUBLISHERS,
  DEMO_STORES,
} from './demoData.js';

// Datos de demostración originales, el catálogo ampliado (demoCatalog.js) y los libros sin ISBN
export const ALL_DEMO_BOOKS = [...DEMO_BOOKS, ...CATALOG_BOOKS, ...DEMO_BOOKS_WITHOUT_ISBN];
export const ALL_DEMO_AUTHORS = [
  ...new Set([...DEMO_AUTHORS, ...CATALOG_AUTHORS, DEMO_LOCAL_AUTHOR]),
];
export const ALL_DEMO_INVENTORY = [...DEMO_INVENTORY, ...CATALOG_INVENTORY];

/** Clave de cada libro de demostración: el ISBN o, si no tiene, el título. */
export const demoBookKey = (book) => book.isbn ?? book.title;

/** Devuelve el documento existente o lo crea (con validación de Mongoose). */
async function findOrCreate(Model, filter, data, counter) {
  const existing = await Model.findOne(filter);
  if (existing) return existing;
  counter.created += 1;
  return Model.create(data);
}

async function seedNamed(Model, names, counter) {
  const byName = new Map();
  for (const name of names) {
    const doc = await findOrCreate(
      Model,
      { name_search: normalizeSearch(name) },
      { name },
      counter,
    );
    byName.set(name, doc);
  }
  return byName;
}

async function seedBooks(authors, publishers, counter) {
  const genres = new Map((await Genre.find().lean()).map((genre) => [genre.slug, genre]));
  const byKey = new Map();
  for (const { authors: authorNames, genre, publisher, ...fields } of ALL_DEMO_BOOKS) {
    const genreDoc = genres.get(genre);
    if (!genreDoc) throw new Error(`Falta el género "${genre}": ejecuta antes npm run seed`);
    const authorDocs = authorNames.map((name) => authors.get(name));
    const author_ids = authorDocs.map((author) => author._id);
    const author_search = buildAuthorSearch(author_ids, authorDocs);
    // Sin ISBN, el libro se identifica por título y autores normalizados (research V2-R5)
    const filter = fields.isbn
      ? { isbn: fields.isbn }
      : { title_search: normalizeSearch(fields.title), author_search };
    const book = await findOrCreate(
      Book,
      filter,
      {
        ...fields,
        ...(DEMO_COVERS[fields.isbn] && { cover_url: DEMO_COVERS[fields.isbn] }),
        author_ids,
        author_search,
        genre_id: genreDoc._id,
        publisher_id: publishers.get(publisher)?._id ?? null,
      },
      counter,
    );
    byKey.set(demoBookKey(fields), book);
  }
  return byKey;
}

/**
 * Carga el catálogo de demostración. Con `demoPassword` (DEMO_PASSWORD) crea además las cuentas
 * de M3 y, si existen las de lector, favoritos y reseñas de M5; `report` recibe el resultado de
 * esos pasos.
 */
export async function seedDemo({ demoPassword, report = () => {} } = {}) {
  const counter = { created: 0 };
  const authors = await seedNamed(Author, ALL_DEMO_AUTHORS, counter);
  const publishers = await seedNamed(Publisher, DEMO_PUBLISHERS, counter);
  const books = await seedBooks(authors, publishers, counter);

  const stores = new Map();
  for (const store of DEMO_STORES) {
    stores.set(store.name, await findOrCreate(Store, { name: store.name }, store, counter));
  }
  for (const [storeName, bookKey, stock, storePrice] of ALL_DEMO_INVENTORY) {
    const store_id = stores.get(storeName)._id;
    const book = books.get(bookKey);
    // V2: el precio de la librería es obligatorio; sin precio propio se usa el de referencia
    await findOrCreate(
      StoreBook,
      { store_id, book_id: book._id },
      { store_id, book_id: book._id, stock, store_price_cents: storePrice ?? book.price_cents },
      counter,
    );
  }
  // Resúmenes de ofertas (derivados): se recalculan siempre y no cuentan como registros nuevos
  for (const book of books.values()) await refreshBookOffers(book._id);
  report(await seedDemoAccounts(demoPassword, counter));
  report(await seedDemoCommunity(books, counter));
  return counter.created;
}

async function main() {
  if (ENV.NODE_ENV === 'production') {
    throw new Error('seed:demo no se ejecuta con NODE_ENV=production');
  }
  await connectDb();
  console.info(`Conectado a ${describeConnection()}`);
  const created = await seedDemo({
    demoPassword: process.env.DEMO_PASSWORD,
    report: (message) => console.info(message),
  });
  console.info(`Datos de demostración listos: ${created} registros nuevos`);
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`seed:demo ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
