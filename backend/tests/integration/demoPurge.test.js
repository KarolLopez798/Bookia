// Retirada de los datos de demostración (V3 T055; FR-034)
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as models from '../../src/models/index.js';
import { addFavorite } from '../../src/services/favoriteService.js';
import { DEMO_LOCAL_AUTHOR } from '../../src/scripts/demoData.js';
import { applyPurge, planPurge } from '../../src/scripts/demoPurge.js';
import { seedGenres } from '../../src/scripts/seed.js';
import { seedDemo } from '../../src/scripts/seedDemo.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createReader, createReservation, createReview } from '../helpers/factories.js';

const { AuditLog, Author, Book, Favorite, Reservation, Review, Store, StoreBook, User } = models;
const FICTITIOUS = /edición de demostración/;
let reader;
let realBook;
let demo;

/** Recuento de cada colección, para comprobar que simular no escribe. */
const snapshot = async () =>
  Object.fromEntries(
    await Promise.all(
      Object.entries(models).map(async ([name, model]) => [name, await model.countDocuments()]),
    ),
  );

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  await seedGenres();
  await seedDemo({ demoPassword: 'Pruebas12345' });
  // Una persona real que interactúa con datos demo y con un libro real
  reader = await createReader({ email: 'persona@prueba.dev' });
  demo = await User.findOne({ email: 'lectora.demo@bookia.test' });
  realBook = await Book.findOne({ title: 'Cien años de soledad' });
  const store = await Store.findOne({ name: 'Librería Diamante' });
  await createReview({ reader, book: realBook, rating: 2 });
  await addFavorite(reader._id, realBook._id);
  await createReservation({ reader, store, book: realBook, status: 'accepted' });
}, 120_000);
afterAll(stopDb);

describe('demo:purge', () => {
  it('por defecto solo simula y dice cómo quedaría el catálogo', async () => {
    const before = await snapshot();
    const plan = await planPurge({ withStores: true });
    expect(plan.libros).toHaveLength(2);
    expect(plan.librerias).toHaveLength(4);
    expect(plan.cuentas).toHaveLength(3);
    expect(plan).toMatchObject({
      autor: DEMO_LOCAL_AUTHOR,
      reservas: 1,
      queda: { libros: before.Book - 2, librerias: 0, ofertas: 0 },
    });
    // Sin pedirlo, ninguna librería: las de seed:demo tienen datos reales
    expect((await planPurge()).librerias).toEqual([]);
    expect(await snapshot()).toEqual(before);
  });

  it('con --with-stores retira todo lo de demostración y lo relacionado, y nada más', async () => {
    const books = await Book.countDocuments();
    await applyPurge({ withStores: true });
    expect(await Book.countDocuments()).toBe(books - 2);
    expect(await Book.countDocuments({ title: FICTITIOUS })).toBe(0);
    expect(await Author.countDocuments({ name: DEMO_LOCAL_AUTHOR })).toBe(0);
    for (const model of [Store, StoreBook, Reservation, models.StoreApplication]) {
      expect(await model.countDocuments()).toBe(0);
    }
    expect((await User.find()).map(({ email }) => email)).toEqual(['persona@prueba.dev']);

    // Lo de la persona real se conserva y los resúmenes del libro cuentan solo con ella
    expect(await Review.countDocuments()).toBe(1);
    expect(await Favorite.countDocuments()).toBe(1);
    expect(await Book.findById(realBook._id)).toMatchObject({
      favorites_count: 1,
      rating_avg: 2,
      rating_users: 1,
      reviews_count: 1,
    });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    const types = await AuditLog.distinct('entity_type', { action: 'delete', user_id: null });
    expect(types.sort()).toEqual(['author', 'book', 'store', 'store_book', 'user']);
    // Repetirla no hace nada
    expect(await applyPurge({ withStores: true })).toEqual({ libros: 0, librerias: 0, cuentas: 0 });
  }, 120_000);

  it('por defecto conserva las librerías, su inventario y las reservas de otros', async () => {
    const offers = await StoreBook.countDocuments({ book_id: realBook._id });
    await applyPurge();
    expect(await Store.countDocuments()).toBe(4);
    expect(await Store.countDocuments({ owner_user_id: null })).toBe(4);
    expect(await StoreBook.countDocuments({ book_id: realBook._id })).toBe(offers);
    expect(await Reservation.countDocuments({ user_id: reader._id, is_active: true })).toBe(1);
    expect(await User.exists({ _id: demo._id })).toBeNull();
  }, 120_000);

  it('no retira al único administrador activo', async () => {
    await User.deleteMany({});
    await User.create({
      name: 'Admin Demo',
      email: 'admin.demo@bookia.test',
      password_hash: 'x',
      role: 'admin',
    });
    await expect(applyPurge()).rejects.toThrow(/único administrador/);
    expect(await User.countDocuments()).toBe(1);
  });
});
