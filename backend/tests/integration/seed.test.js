// Los seeds son idempotentes: ejecutarlos dos veces no duplica registros
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import * as models from '../../src/models/index.js';
import { GENRES, seedAdmin, seedGenres } from '../../src/scripts/seed.js';
import { DEMO_STORES } from '../../src/scripts/demoData.js';
import { ALL_DEMO_BOOKS, ALL_DEMO_INVENTORY, seedDemo } from '../../src/scripts/seedDemo.js';
import { DEMO_ACCOUNTS, DEMO_OWNED_STORE } from '../../src/scripts/demoAccounts.js';
import { DEMO_FAVORITES, DEMO_REVIEWS } from '../../src/scripts/demoCommunity.js';
import { deleteStoreCascade } from '../../src/services/cascadeService.js';
import { runInTransaction } from '../../src/services/transaction.js';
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
    // Sin cuentas de lector tampoco hay favoritos ni reseñas de demostración (T086)
    expect(messages[1]).toMatch(/no se crean favoritos ni reseñas/);
    expect(await models.Favorite.countDocuments()).toBe(0);

    // 3 cuentas y 1 solicitud (M3), más los favoritos y las reseñas de M5
    expect(await seedDemo({ demoPassword: 'Demo2026', report })).toBe(
      4 + DEMO_FAVORITES.length + DEMO_REVIEWS.length,
    );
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

  it('seedDemo crea favoritos y reseñas de ejemplo con los resúmenes coherentes (T086)', async () => {
    const reader = await models.User.findOne({ email: DEMO_ACCOUNTS.reader.email }).lean();
    expect(await models.Favorite.countDocuments()).toBe(DEMO_FAVORITES.length);
    expect(await models.Review.countDocuments()).toBe(DEMO_REVIEWS.length);
    expect(await models.Review.countDocuments({ author_name: reader.name })).toBe(3);

    // «Cien años de soledad»: dos favoritos y la lectora con dos reseñas (3 y luego 5)
    const cien = await models.Book.findOne({ isbn: '9780307474728' }).lean();
    expect(cien).toMatchObject({ favorites_count: 2, rating_users: 2, reviews_count: 3 });
    expect(cien.rating_avg).toBe(4.5);
    // Driver nativo: sanitizeFilter neutralizaría $gt en Mongoose
    const liked = await models.Book.collection.find({ favorites_count: { $gt: 0 } }).toArray();
    expect(liked.length).toBeGreaterThan(0);
    for (const book of liked) {
      expect(book.favorites_count).toBe(
        await models.Favorite.countDocuments({ book_id: book._id }),
      );
    }
  });

  it('B2: una cuenta demo con otro rol no se usa ni recibe la tienda (revisión de M3)', async () => {
    const messages = [];
    const report = (message) => messages.push(message);
    const storeUser = await models.User.findOne({ email: DEMO_ACCOUNTS.store.email });
    const owned = await models.Store.findOne({ owner_user_id: storeUser._id });
    // El administrador retira «Librería Demo Centro»: su cuenta vuelve a ser de lector
    await runInTransaction((session) => deleteStoreCascade(owned._id, null, session));
    expect((await models.User.findById(storeUser._id)).role).toBe('user');

    await seedDemo({ demoPassword: 'Demo2026', report });
    // La tienda se vuelve a crear sin propietario y no se asigna a una cuenta de lector
    const recreated = await models.Store.findOne({ name: DEMO_OWNED_STORE }).lean();
    expect(recreated.owner_user_id).toBeNull();
    expect((await models.User.findById(storeUser._id)).role).toBe('user');
    expect(messages.join(' ')).toMatch(/libreria\.demo@bookia\.test ya existe con otro rol/);

    // Si el correo de la lectora es de un administrador, no se toca ni se usa para la comunidad
    const reader = await models.User.findOne({ email: DEMO_ACCOUNTS.reader.email });
    await models.Favorite.collection.deleteMany({ user_id: reader._id });
    await models.Review.collection.deleteMany({ user_id: reader._id });
    await models.User.updateOne({ _id: reader._id }, { $set: { role: 'admin' } });
    messages.length = 0;
    await seedDemo({ demoPassword: 'Demo2026', report });
    expect((await models.User.findById(reader._id)).role).toBe('admin');
    expect(await models.Favorite.countDocuments({ user_id: reader._id })).toBe(0);
    expect(await models.Review.countDocuments({ user_id: reader._id })).toBe(0);
    expect(messages.join(' ')).toMatch(/lectora\.demo@bookia\.test ya existe con otro rol/);
    // El solicitante sigue siendo un lector y conserva sus datos de ejemplo
    const applicant = await models.User.findOne({ email: DEMO_ACCOUNTS.applicant.email });
    expect(await models.Review.countDocuments({ user_id: applicant._id })).toBe(2);
  });
});
