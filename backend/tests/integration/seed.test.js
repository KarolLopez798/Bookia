// Los seeds son idempotentes: ejecutarlos dos veces no duplica registros
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as models from '../../src/models/index.js';
import { GENRES, seedAdmin, seedGenres } from '../../src/scripts/seed.js';
import { DEMO_STORES } from '../../src/scripts/demoData.js';
import { ALL_DEMO_BOOKS, ALL_DEMO_INVENTORY, seedDemo } from '../../src/scripts/seedDemo.js';
import { DEMO_ACCOUNTS, DEMO_OWNED_STORE } from '../../src/scripts/demoAccounts.js';
import { isValidIsbn } from '../../src/utils/isbn.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';

beforeAll(async () => {
  await startDb();
  await clearDb();
});
afterAll(stopDb);

const counts = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(models).map(async ([name, model]) => [name, await model.countDocuments()]),
    ),
  );

describe('seeds', () => {
  it('seedGenres y seedDemo no duplican al repetirse', async () => {
    expect(await seedGenres()).toBe(GENRES.length);
    expect(await seedGenres()).toBe(0);

    expect(await seedDemo()).toBeGreaterThan(0);
    const first = await counts();
    expect(await seedDemo()).toBe(0);
    expect(await counts()).toEqual(first);

    expect(first).toMatchObject({
      Genre: GENRES.length,
      Book: ALL_DEMO_BOOKS.length,
      Store: DEMO_STORES.length,
      StoreBook: ALL_DEMO_INVENTORY.length,
    });
  });

  it('el catálogo de demostración tiene al menos 15 libros en cada género', async () => {
    const perGenre = await models.Book.aggregate([
      { $group: { _id: '$genre_id', n: { $sum: 1 } } },
    ]);
    expect(perGenre).toHaveLength(GENRES.length);
    expect(Math.min(...perGenre.map((genre) => genre.n))).toBeGreaterThanOrEqual(15);
  });

  it('los ISBN de demostración son válidos y no se repiten; hay libros sin ISBN', () => {
    const isbns = ALL_DEMO_BOOKS.map((book) => book.isbn).filter(Boolean);
    expect(isbns.every(isValidIsbn)).toBe(true);
    expect(new Set(isbns).size).toBe(isbns.length);
    expect(ALL_DEMO_BOOKS.length - isbns.length).toBe(2);
  });

  it('V2: libros sin ISBN, portadas https y resúmenes de ofertas calculados', async () => {
    expect(await models.Book.collection.countDocuments({ isbn: { $exists: false } })).toBe(2);
    // Driver nativo: sanitizeFilter neutralizaría $type y $exists en Mongoose
    const covered = await models.Book.collection.find({ cover_url: { $type: 'string' } }).toArray();
    expect(covered.length).toBeGreaterThanOrEqual(3);
    expect(covered.every((book) => book.cover_url.startsWith('https://'))).toBe(true);
    // Todas las ofertas tienen precio y los resúmenes coinciden con ellas
    expect(await models.StoreBook.collection.countDocuments({ store_price_cents: null })).toBe(0);
    const cien = await models.Book.findOne({ isbn: '9780307474728' }).lean();
    expect(cien).toMatchObject({ offer_prices: [37900, 39900], available_offers: 2 });
    expect(cien.min_price_cents).toBe(37900);
  });

  it('seedAdmin crea el administrador una sola vez y valida la contraseña', async () => {
    const admin = { name: 'Admin', email: 'Admin@Bookia.dev', password: 'Segura123' };
    expect(await seedAdmin({})).toMatch(/vacíos/);
    expect(await seedAdmin({ ...admin, password: 'corta' })).toMatch(/8 caracteres/);
    expect(await seedAdmin(admin)).toMatch(/creado/);
    expect(await seedAdmin(admin)).toMatch(/ya existe/);
    const users = await models.User.find({ email: 'admin@bookia.dev' }).lean();
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe('admin');
    expect(users[0].password_hash).not.toBe('Segura123');
  });
  it('seedDemo con DEMO_PASSWORD crea las cuentas de M3 una sola vez (T054)', async () => {
    const messages = [];
    const report = (message) => messages.push(message);
    await seedDemo({ demoPassword: 'corta', report });
    expect(messages[0]).toMatch(/8 caracteres/);
    expect(await models.User.countDocuments({ email: /@bookia\.test$/ })).toBe(0);

    expect(await seedDemo({ demoPassword: 'Demo2026', report })).toBe(4);
    const before = await counts();
    expect(await seedDemo({ demoPassword: 'Demo2026', report })).toBe(0);
    expect(await counts()).toEqual(before);

    const storeUser = await models.User.findOne({ email: DEMO_ACCOUNTS.store.email }).lean();
    expect(storeUser.role).toBe('store');
    const owned = await models.Store.findOne({ owner_user_id: storeUser._id }).lean();
    expect(owned.name).toBe(DEMO_OWNED_STORE);
    const applicant = await models.User.findOne({ email: DEMO_ACCOUNTS.applicant.email }).lean();
    expect(
      await models.StoreApplication.countDocuments({ user_id: applicant._id, status: 'pending' }),
    ).toBe(1);
    expect((await models.User.findOne({ email: DEMO_ACCOUNTS.reader.email })).role).toBe('user');
  });
});
