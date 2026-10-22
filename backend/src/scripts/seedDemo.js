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
import {
  DEMO_AUTHORS,
  DEMO_BOOKS,
  DEMO_INVENTORY,
  DEMO_PUBLISHERS,
  DEMO_STORES,
} from './demoData.js';

// Datos de demostración originales más el catálogo ampliado (demoCatalog.js)
export const ALL_DEMO_BOOKS = [...DEMO_BOOKS, ...CATALOG_BOOKS];
export const ALL_DEMO_AUTHORS = [...new Set([...DEMO_AUTHORS, ...CATALOG_AUTHORS])];
export const ALL_DEMO_INVENTORY = [...DEMO_INVENTORY, ...CATALOG_INVENTORY];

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
  const byIsbn = new Map();
  for (const { authors: authorNames, genre, publisher, ...fields } of ALL_DEMO_BOOKS) {
    const genreDoc = genres.get(genre);
    if (!genreDoc) throw new Error(`Falta el género "${genre}": ejecuta antes npm run seed`);
    const authorDocs = authorNames.map((name) => authors.get(name));
    const author_ids = authorDocs.map((author) => author._id);
    const book = await findOrCreate(
      Book,
      { isbn: fields.isbn },
      {
        ...fields,
        author_ids,
        author_search: buildAuthorSearch(author_ids, authorDocs),
        genre_id: genreDoc._id,
        publisher_id: publishers.get(publisher)?._id ?? null,
      },
      counter,
    );
    byIsbn.set(fields.isbn, book);
  }
  return byIsbn;
}

export async function seedDemo() {
  const counter = { created: 0 };
  const authors = await seedNamed(Author, ALL_DEMO_AUTHORS, counter);
  const publishers = await seedNamed(Publisher, DEMO_PUBLISHERS, counter);
  const books = await seedBooks(authors, publishers, counter);

  const stores = new Map();
  for (const store of DEMO_STORES) {
    stores.set(store.name, await findOrCreate(Store, { name: store.name }, store, counter));
  }
  for (const [storeName, isbn, stock, storePrice] of ALL_DEMO_INVENTORY) {
    const store_id = stores.get(storeName)._id;
    const book = books.get(isbn);
    // V2: el precio de la librería es obligatorio; sin precio propio se usa el de referencia
    await findOrCreate(
      StoreBook,
      { store_id, book_id: book._id },
      { store_id, book_id: book._id, stock, store_price_cents: storePrice ?? book.price_cents },
      counter,
    );
  }
  return counter.created;
}

async function main() {
  if (ENV.NODE_ENV === 'production') {
    throw new Error('seed:demo no se ejecuta con NODE_ENV=production');
  }
  await connectDb();
  console.info(`Conectado a ${describeConnection()}`);
  const created = await seedDemo();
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
