// Migración de V1 a V2 sobre datos con la forma de V1, en memoria (data-model.md § Migración; T033)
import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AuditLog, Book, Store, StoreBook, User } from '../../src/models/index.js';
import {
  applyMigration,
  parseArgs,
  planMigration,
  rollbackMigration,
} from '../../src/scripts/migrateV2.js';
import { startDb, stopDb } from '../helpers/db.js';
import { makeIsbn13 } from '../helpers/factories.js';

const ids = {
  genre: new mongoose.Types.ObjectId(),
  book: new mongoose.Types.ObjectId(),
  pricedBook: new mongoose.Types.ObjectId(),
  store: new mongoose.Types.ObjectId(),
  inherited: new mongoose.Types.ObjectId(),
  own: new mongoose.Types.ObjectId(),
};

/** Deja la base como la de V1: índice isbn_1 y documentos sin los campos de V2. */
async function seedV1() {
  await Book.collection.dropIndex('isbn_unique');
  await Book.collection.createIndex({ isbn: 1 }, { unique: true, name: 'isbn_1' });
  const book = (id, title, n, price) => ({
    _id: id,
    title,
    title_search: title.toLowerCase(),
    author_search: 'autora',
    author_ids: [],
    genre_id: ids.genre,
    isbn: makeIsbn13(n),
    price_cents: price,
  });
  await Book.collection.insertMany([
    book(ids.book, 'Libro con precio heredado', 501, 25000),
    book(ids.pricedBook, 'Libro con precio propio', 502, 30000),
  ]);
  await Store.collection.insertOne({
    _id: ids.store,
    name: 'Tienda V1',
    address: 'Dirección, 73160 Huauchinango, Pue.',
    opening_hours: 'L–V',
  });
  await StoreBook.collection.insertMany([
    {
      _id: ids.inherited,
      store_id: ids.store,
      book_id: ids.book,
      stock: 2,
      store_price_cents: null,
      reserved_count: 0,
    },
    {
      _id: ids.own,
      store_id: ids.store,
      book_id: ids.pricedBook,
      stock: 0,
      store_price_cents: 28000,
      reserved_count: 0,
    },
  ]);
  await User.collection.insertOne({
    name: 'Admin V1',
    email: 'admin@v1.dev',
    password_hash: 'hash',
    role: 'admin',
    status: 'active',
  });
}

const snapshot = async () => ({
  books: await Book.collection.find().sort({ _id: 1 }).toArray(),
  stores: await Store.collection.find().toArray(),
  offers: await StoreBook.collection.find().sort({ _id: 1 }).toArray(),
  users: await User.collection.find().toArray(),
  indexes: (await Book.collection.indexes()).map((index) => index.name).sort(),
});

beforeAll(async () => {
  await startDb();
  await seedV1();
});
afterAll(stopDb);

describe('migrateV2', () => {
  it('la simulación informa sin escribir nada', async () => {
    const before = await snapshot();
    const plan = await planMigration();
    expect(plan).toMatchObject({
      legacy_isbn_index: true,
      stores: 1,
      store_prices: 1,
      books: 2,
      users: 1,
    });
    expect(await snapshot()).toEqual(before);
  });

  it('aplica los cinco pasos', async () => {
    const report = await applyMigration();
    expect(report).toMatchObject({
      legacy_index_dropped: true,
      stores: 1,
      store_prices: 1,
      books: 2,
      users: 1,
    });

    const { indexes } = await snapshot();
    expect(indexes).toContain('isbn_unique');
    expect(indexes).not.toContain('isbn_1');

    const store = await Store.collection.findOne({ _id: ids.store });
    expect(store).toMatchObject({ status: 'active', pickup_window_days: 3, owner_user_id: null });

    const inherited = await StoreBook.collection.findOne({ _id: ids.inherited });
    expect(inherited.store_price_cents).toBe(25000);
    expect((await StoreBook.collection.findOne({ _id: ids.own })).store_price_cents).toBe(28000);
    expect(await AuditLog.countDocuments({ entity_type: 'store_book', user_id: null })).toBe(1);

    const book = await Book.collection.findOne({ _id: ids.book });
    expect(book).toMatchObject({
      favorites_count: 0,
      rating_avg: null,
      offer_prices: [25000],
      available_offers: 1,
      min_price_cents: 25000,
    });
    const soldOut = await Book.collection.findOne({ _id: ids.pricedBook });
    expect(soldOut).toMatchObject({ available_offers: 0, min_price_cents: 28000 });
    expect((await User.collection.findOne({ email: 'admin@v1.dev' })).token_version).toBe(0);
  });

  it('repetirla no cambia nada', async () => {
    const before = await snapshot();
    const report = await applyMigration();
    expect(report).toMatchObject({
      legacy_index_dropped: false,
      stores: 0,
      store_prices: 0,
      books: 0,
      users: 0,
    });
    const after = await snapshot();
    expect(after.offers).toEqual(before.offers);
    expect(after.stores).toEqual(before.stores);
    expect(after.indexes).toEqual(before.indexes);
    expect(await planMigration()).toMatchObject({ stores: 0, store_prices: 0, books: 0, users: 0 });
  });

  it('la reversión deja los datos con la forma de V1', async () => {
    const report = await rollbackMigration();
    expect(report).toMatchObject({ legacy_index_restored: true, store_prices: 1 });
    const { indexes, stores, offers, books, users } = await snapshot();
    expect(indexes).toContain('isbn_1');
    expect(indexes).not.toContain('isbn_unique');
    expect(stores[0]).not.toHaveProperty('status');
    expect(
      offers.find((offer) => String(offer._id) === String(ids.inherited)).store_price_cents,
    ).toBeNull();
    expect(offers.find((offer) => String(offer._id) === String(ids.own)).store_price_cents).toBe(
      28000,
    );
    expect(books[0]).not.toHaveProperty('offer_prices');
    expect(users[0]).not.toHaveProperty('token_version');
  });

  it('lee el modo de los argumentos y rechaza combinaciones contradictorias', () => {
    expect(parseArgs([])).toEqual({ mode: 'dry-run', force: false });
    expect(parseArgs(['--apply'])).toEqual({ mode: 'apply', force: false });
    expect(parseArgs(['--rollback', '--force'])).toEqual({ mode: 'rollback', force: true });
    expect(() => parseArgs(['--apply', '--rollback'])).toThrow(/no los dos/);
  });
});
