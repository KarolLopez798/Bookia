// Migración de los datos de Bookia V1 a V2 (specs/002-bookia-v2/data-model.md § Migración).
// Idempotente. Por defecto solo simula (--dry-run); --apply escribe y --rollback deshace los pasos
// reversibles. Usa el driver nativo: así no intervienen sanitizeFilter ni los valores por defecto.
// Solo debe ejecutarse con autorización expresa y primero sobre una base aislada.
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import * as models from '../models/index.js';
import { refreshBookOffers } from '../services/offerStatsService.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';

const { AuditLog, Book, Store, StoreBook, User } = models;
const LEGACY_ISBN_INDEX = 'isbn_1';
const PRICE_LABEL = 'migración V2: precio heredado del libro';

const STORE_DEFAULTS = {
  status: 'active',
  pickup_window_days: ENV.DEFAULT_PICKUP_DAYS,
  owner_user_id: null,
  suspended_at: null,
  suspension_reason: null,
};
const BOOK_DEFAULTS = {
  favorites_count: 0,
  rating_avg: null,
  rating_users: 0,
  reviews_count: 0,
};
const missing = (field) => ({ [field]: { $exists: false } });

async function hasLegacyIsbnIndex() {
  const indexes = await Book.collection.indexes();
  return indexes.some((index) => index.name === LEGACY_ISBN_INDEX);
}

/** Cuenta lo que haría cada paso sin escribir nada. */
export async function planMigration() {
  const indexes = {};
  for (const [name, model] of Object.entries(models)) {
    const { toDrop, toCreate } = await model.diffIndexes();
    if (toDrop.length || toCreate.length) indexes[name] = { toDrop, toCreate: toCreate.length };
  }
  return {
    indexes,
    legacy_isbn_index: await hasLegacyIsbnIndex(),
    stores: await Store.collection.countDocuments(missing('status')),
    store_prices: await StoreBook.collection.countDocuments({ store_price_cents: null }),
    books: await Book.collection.countDocuments(missing('favorites_count')),
    books_to_refresh: await Book.collection.countDocuments(),
    users: await User.collection.countDocuments(missing('token_version')),
  };
}

/** Rellena los precios de las ofertas sin precio propio y guarda cuáles eran, para revertir. */
async function migrateStorePrices(report) {
  const offers = await StoreBook.collection.find({ store_price_cents: null }).toArray();
  for (const offer of offers) {
    const book = await Book.collection.findOne(
      { _id: offer.book_id },
      { projection: { price_cents: 1 } },
    );
    if (!Number.isInteger(book?.price_cents)) {
      report.skipped_offers.push(String(offer._id));
      continue;
    }
    await StoreBook.collection.updateOne(
      { _id: offer._id, store_price_cents: null },
      { $set: { store_price_cents: book.price_cents } },
    );
    await AuditLog.create({
      user_id: null,
      action: 'update',
      entity_type: 'store_book',
      entity_id: offer._id,
      entity_label: PRICE_LABEL,
      before: { store_price_cents: null },
      after: { store_price_cents: book.price_cents },
    });
    report.store_prices += 1;
  }
}

/** Aplica los pasos 1 a 5. Repetirlo no cambia nada. */
export async function applyMigration() {
  const report = { legacy_index_dropped: false, store_prices: 0, skipped_offers: [] };

  // 1. Índices: el único de ISBN pasa a ser parcial (research V2-R4)
  if (await hasLegacyIsbnIndex()) {
    await Book.collection.dropIndex(LEGACY_ISBN_INDEX);
    report.legacy_index_dropped = true;
  }
  for (const model of Object.values(models)) await model.syncIndexes();

  // 2. Tiendas de V1: activas, sin propietario y con el plazo por defecto
  report.stores = 0;
  for (const [field, value] of Object.entries(STORE_DEFAULTS)) {
    const result = await Store.collection.updateMany(missing(field), { $set: { [field]: value } });
    if (field === 'status') report.stores = result.modifiedCount;
  }

  // 3. Ofertas sin precio propio: toman el precio de referencia del libro
  await migrateStorePrices(report);

  // 4. Resúmenes de los libros
  const booksResult = await Book.collection.updateMany(missing('favorites_count'), {
    $set: BOOK_DEFAULTS,
  });
  report.books = booksResult.modifiedCount;
  const bookIds = await Book.collection.distinct('_id');
  for (const bookId of bookIds) await refreshBookOffers(bookId);
  report.books_refreshed = bookIds.length;

  // 5. Usuarios: versión de sesión 0 (los tokens de V1 ya cuentan como 0)
  const usersResult = await User.collection.updateMany(missing('token_version'), {
    $set: { token_version: 0 },
  });
  report.users = usersResult.modifiedCount;
  return report;
}

/** Deshace los pasos reversibles. Solo tiene sentido justo después de aplicar, antes de usar V2. */
export async function rollbackMigration() {
  const report = { legacy_index_restored: false, warnings: [] };

  // 1. El índice antiguo solo se puede recrear si todos los libros tienen ISBN
  const withoutIsbn = await Book.collection.countDocuments(missing('isbn'));
  if (withoutIsbn > 0) {
    report.warnings.push(
      `${withoutIsbn} libros sin ISBN: no se recrea el índice ${LEGACY_ISBN_INDEX}`,
    );
  } else if (!(await hasLegacyIsbnIndex())) {
    const indexes = await Book.collection.indexes();
    if (indexes.some((index) => index.name === 'isbn_unique')) {
      await Book.collection.dropIndex('isbn_unique');
    }
    await Book.collection.createIndex({ isbn: 1 }, { unique: true, name: LEGACY_ISBN_INDEX });
    report.legacy_index_restored = true;
  }

  // 2. Campos nuevos de las tiendas
  const unsetStores = Object.fromEntries(Object.keys(STORE_DEFAULTS).map((key) => [key, '']));
  report.stores = (await Store.collection.updateMany({}, { $unset: unsetStores })).modifiedCount;

  // 3. Precios heredados: vuelven a null según lo que registró la migración
  const entries = await AuditLog.collection
    .find({ entity_type: 'store_book', entity_label: PRICE_LABEL })
    .toArray();
  report.store_prices = 0;
  for (const entry of entries) {
    const result = await StoreBook.collection.updateOne(
      { _id: entry.entity_id, store_price_cents: entry.after.store_price_cents },
      { $set: { store_price_cents: null } },
    );
    report.store_prices += result.modifiedCount;
  }

  // 4 y 5. Resúmenes de los libros y versión de sesión
  const unsetBooks = Object.fromEntries(
    [...Object.keys(BOOK_DEFAULTS), 'offer_prices', 'available_offers', 'min_price_cents'].map(
      (key) => [key, ''],
    ),
  );
  report.books = (await Book.collection.updateMany({}, { $unset: unsetBooks })).modifiedCount;
  report.users = (
    await User.collection.updateMany({}, { $unset: { token_version: '' } })
  ).modifiedCount;
  return report;
}

/** Lee el modo de los argumentos: dry-run (por defecto), apply o rollback. */
export function parseArgs(argv) {
  const flags = new Set(argv);
  if (flags.has('--apply') && flags.has('--rollback')) {
    throw new Error('Usa --apply o --rollback, no los dos');
  }
  const mode = flags.has('--apply') ? 'apply' : flags.has('--rollback') ? 'rollback' : 'dry-run';
  return { mode, force: flags.has('--force') };
}

async function main() {
  const { mode, force } = parseArgs(process.argv.slice(2));
  if (ENV.NODE_ENV === 'production' && !force) {
    throw new Error('migrate:v2 no se ejecuta con NODE_ENV=production sin --force');
  }
  await connectDb(undefined, { autoSync: false });
  console.info(`Conectado a ${describeConnection()} · modo: ${mode}`);
  const run = { 'dry-run': planMigration, apply: applyMigration, rollback: rollbackMigration };
  console.info(JSON.stringify(await run[mode](), null, 2));
  if (mode === 'dry-run')
    console.info('Simulación: no se ha escrito nada. Usa --apply para migrar.');
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`migrate:v2 ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
