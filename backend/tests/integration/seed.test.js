// Los seeds son idempotentes: ejecutarlos dos veces no duplica registros
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as models from '../../src/models/index.js';
import { GENRES, seedAdmin, seedGenres } from '../../src/scripts/seed.js';
import { DEMO_STORES } from '../../src/scripts/demoData.js';
import { ALL_DEMO_BOOKS, ALL_DEMO_INVENTORY, seedDemo } from '../../src/scripts/seedDemo.js';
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

  it('los ISBN de demostración son válidos y no se repiten', () => {
    const isbns = ALL_DEMO_BOOKS.map((book) => book.isbn);
    expect(isbns.every(isValidIsbn)).toBe(true);
    expect(new Set(isbns).size).toBe(isbns.length);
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
});
