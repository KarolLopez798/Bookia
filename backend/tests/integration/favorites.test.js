// Favoritos del lector y su contador en Book (FR-039, US5 escenarios 1, 2 y 5, research V2-R11;
// T073). También la baja de un libro con favoritos y reseñas (research V2-R15; T082)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Book, Favorite, Review, ReviewReport } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createReader,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
const MISSING_ID = '0123456789abcdef01234567';

beforeAll(startDb);
afterEach(clearDb);
afterAll(stopDb);

const favoritesCount = async (book) => (await Book.findById(book._id).lean()).favorites_count;
const put = (book, cookie) => request(app).put(`/api/favorites/${book._id}`).set('Cookie', cookie);
const remove = (book, cookie) =>
  request(app).delete(`/api/favorites/${book._id}`).set('Cookie', cookie);

describe('PUT y DELETE /api/favorites/:bookId', () => {
  it('son idempotentes: un solo documento y el contador ajustado una sola vez', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());

    expect((await put(book, cookie)).status).toBe(204);
    expect((await put(book, cookie)).status).toBe(204);
    expect(await Favorite.countDocuments({ book_id: book._id })).toBe(1);
    expect(await favoritesCount(book)).toBe(1);

    expect((await remove(book, cookie)).status).toBe(204);
    expect((await remove(book, cookie)).status).toBe(204);
    expect(await Favorite.countDocuments()).toBe(0);
    expect(await favoritesCount(book)).toBe(0);
  });

  it('cuenta los favoritos activos de varios lectores', async () => {
    const book = await createBook();
    const cookies = [];
    for (let i = 0; i < 3; i += 1) cookies.push(await loginAs(app, await createReader()));
    for (const cookie of cookies) expect((await put(book, cookie)).status).toBe(204);
    expect(await favoritesCount(book)).toBe(3);

    await remove(book, cookies[0]);
    expect(await favoritesCount(book)).toBe(2);
  });

  it('peticiones simultáneas del mismo lector no duplican ni descuadran el contador', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const results = await Promise.all(Array.from({ length: 5 }, () => put(book, cookie)));
    expect(results.map((res) => res.status)).toEqual([204, 204, 204, 204, 204]);
    expect(await Favorite.countDocuments({ book_id: book._id })).toBe(1);
    expect(await favoritesCount(book)).toBe(1);

    await Promise.all(Array.from({ length: 5 }, () => remove(book, cookie)));
    expect(await favoritesCount(book)).toBe(0);
  });

  it('un libro inexistente responde 404 al marcarlo y 204 al desmarcarlo', async () => {
    const cookie = await loginAs(app, await createReader());
    const res = await request(app).put(`/api/favorites/${MISSING_ID}`).set('Cookie', cookie);
    expect(res.status).toBe(404);
    expect(await Favorite.countDocuments()).toBe(0);
    expect(
      (await request(app).delete(`/api/favorites/${MISSING_ID}`).set('Cookie', cookie)).status,
    ).toBe(204);
    expect((await request(app).put('/api/favorites/abc').set('Cookie', cookie)).status).toBe(400);
  });
});

describe('GET /api/favorites', () => {
  it('cada lector ve solo los suyos, del más reciente al más antiguo, con su disponibilidad', async () => {
    const [first, second, other] = [await createBook(), await createBook(), await createBook()];
    const ana = await loginAs(app, await createReader());
    const luis = await loginAs(app, await createReader());
    await put(first, ana);
    await put(second, ana);
    await put(other, luis);

    const res = await request(app).get('/api/favorites').set('Cookie', ana);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ page: 1, total: 2, total_pages: 1 });
    expect(res.body.items.map((book) => book.id)).toEqual([String(second._id), String(first._id)]);
    expect(res.body.items[0]).toMatchObject({
      title: second.title,
      is_favorite: true,
      is_available: false,
      available_offers: 0,
      favorites_count: 1,
    });
  });

  it('sin favoritos devuelve una página vacía', async () => {
    const cookie = await loginAs(app, await createReader());
    const res = await request(app).get('/api/favorites').set('Cookie', cookie);
    expect(res.body).toMatchObject({ items: [], total: 0, total_pages: 0 });
  });

  it('una librería o un administrador reciben 403 y un anónimo 401', async () => {
    const store = await loginAs(app, (await createStoreOwner()).user);
    const admin = await loginAs(app, await createAdmin());
    for (const cookie of [store, admin]) {
      expect((await request(app).get('/api/favorites').set('Cookie', cookie)).status).toBe(403);
    }
    expect((await request(app).get('/api/favorites')).status).toBe(401);
  });
});

describe('is_favorite en el catálogo', () => {
  it('solo aparece con sesión de lector, en el listado y en la ficha', async () => {
    const liked = await createBook({ title: 'Aura' });
    const plain = await createBook({ title: 'Zorba' });
    const reader = await loginAs(app, await createReader());
    await put(liked, reader);

    const list = await request(app).get('/api/books').set('Cookie', reader);
    const byTitle = Object.fromEntries(list.body.items.map((book) => [book.title, book]));
    expect(byTitle.Aura.is_favorite).toBe(true);
    expect(byTitle.Zorba.is_favorite).toBe(false);

    const detail = await request(app).get(`/api/books/${liked._id}`).set('Cookie', reader);
    expect(detail.body).toMatchObject({ is_favorite: true, favorites_count: 1 });
    const other = await request(app).get(`/api/books/${plain._id}`).set('Cookie', reader);
    expect(other.body.is_favorite).toBe(false);

    const admin = await loginAs(app, await createAdmin());
    for (const cookie of [undefined, admin, 'bookia_session=token-no-valido']) {
      const req = request(app).get('/api/books');
      const res = cookie ? await req.set('Cookie', cookie) : await req;
      expect(res.status).toBe(200);
      expect(res.body.items[0]).not.toHaveProperty('is_favorite');
    }
  });
});

describe('retirar un libro con favoritos y reseñas', () => {
  it('el impacto los cuenta y la baja los borra junto con los reportes', async () => {
    const book = await createBook();
    const kept = await createBook();
    const ana = await loginAs(app, await createReader());
    const luis = await loginAs(app, await createReader());
    await put(book, ana);
    await put(book, luis);
    await put(kept, ana);
    const review = await request(app)
      .post(`/api/books/${book._id}/reviews`)
      .set('Cookie', ana)
      .send({ rating: 4, comment: 'Muy bueno' });
    await request(app)
      .post(`/api/reviews/${review.body.id}/reports`)
      .set('Cookie', luis)
      .send({ reason: 'spam' });

    const admin = await loginAs(app, await createAdmin());
    const impact = await request(app)
      .get(`/api/books/${book._id}/deletionImpact`)
      .set('Cookie', admin);
    expect(impact.body).toMatchObject({ stores: 0, favorites: 2, reviews: 1 });

    expect((await request(app).delete(`/api/books/${book._id}`).set('Cookie', admin)).status).toBe(
      204,
    );
    expect(await Favorite.countDocuments({ book_id: book._id })).toBe(0);
    expect(await Review.countDocuments({ book_id: book._id })).toBe(0);
    expect(await ReviewReport.countDocuments()).toBe(0);
    // Los favoritos de otros libros no se tocan
    expect(await Favorite.countDocuments({ book_id: kept._id })).toBe(1);
    const mine = await request(app).get('/api/favorites').set('Cookie', ana);
    expect(mine.body.items.map((item) => item.id)).toEqual([String(kept._id)]);
  });
});
