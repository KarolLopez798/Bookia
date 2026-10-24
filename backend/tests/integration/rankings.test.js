// Rankings públicos (T087, FR-040 y FR-046): Populares por favoritos y Mejor calificados con un
// mínimo de 5 lectores distintos
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Review } from '../../src/models/index.js';
import { recomputeBookRating } from '../../src/services/ratingService.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  addFavorites,
  createBook,
  createOffer,
  createReader,
  createReservation,
  createReview,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let readers;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  readers = [];
  for (let i = 0; i < 6; i += 1) readers.push(await createReader());
});
afterAll(stopDb);

const titles = (res) => res.body.items.map((book) => book.title);
const popular = (query = {}) => request(app).get('/api/rankings/popular').query(query);
const topRated = (query = {}) => request(app).get('/api/rankings/topRated').query(query);

/** Una reseña vigente de cada uno de los primeros `count` lectores con esas calificaciones. */
async function rate(book, ratings) {
  for (const [index, rating] of ratings.entries()) {
    await createReview({ reader: readers[index], book, rating });
  }
}

describe('GET /api/rankings/popular', () => {
  it('ordena por favoritos, desempata por título y excluye los libros sin favoritos', async () => {
    const [zorba, aura, rayuela] = await Promise.all([
      createBook({ title: 'Zorba el griego' }),
      createBook({ title: 'Aura' }),
      createBook({ title: 'Rayuela' }),
    ]);
    await createBook({ title: 'Sin favoritos' });
    await addFavorites(zorba, readers.slice(0, 2));
    await addFavorites(aura, readers.slice(2, 4));
    await addFavorites(rayuela, readers.slice(0, 3));

    const res = await popular();
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Rayuela', 'Aura', 'Zorba el griego']);
    expect(res.body.items[0]).toMatchObject({ favorites_count: 3 });
    expect(res.body.total).toBe(3);
  });

  it('las reseñas y las reservas no influyen', async () => {
    const owner = await createStoreOwner();
    const [loved, reviewed] = await Promise.all([
      createBook({ title: 'Querido' }),
      createBook({ title: 'Reseñado' }),
    ]);
    await addFavorites(loved, readers.slice(0, 1));
    await rate(reviewed, [5, 5, 5, 5, 5]);
    await createOffer({ store: owner.store, book: reviewed });
    await createReservation({ reader: readers[0], store: owner.store, book: reviewed });
    expect(titles(await popular())).toEqual(['Querido']);
  });

  it('pagina y marca is_favorite con sesión de lector', async () => {
    const books = [];
    for (const title of ['A', 'B', 'C']) books.push(await createBook({ title }));
    for (const book of books) await addFavorites(book, readers.slice(0, 1));
    const second = await popular({ limit: 2, page: 2 });
    expect(titles(second)).toEqual(['C']);
    expect(second.body).toMatchObject({ page: 2, total: 3, total_pages: 2 });

    const cookie = await loginAs(app, readers[0]);
    const mine = await request(app).get('/api/rankings/popular').set('Cookie', cookie);
    expect(mine.body.items.every((book) => book.is_favorite === true)).toBe(true);
  });

  it('sin favoritos devuelve una página vacía', async () => {
    await createBook();
    const res = await popular();
    expect(res.body).toMatchObject({ items: [], total: 0 });
  });
});

describe('GET /api/rankings/topRated', () => {
  it('exige 5 lectores distintos: con 4 no aparece y con 5 sí', async () => {
    const book = await createBook({ title: 'Pedro Páramo' });
    await rate(book, [5, 5, 5, 5]);
    expect((await topRated()).body.items).toEqual([]);
    await createReview({ reader: readers[4], book, rating: 4 });
    const res = await topRated();
    expect(titles(res)).toEqual(['Pedro Páramo']);
    expect(res.body.items[0]).toMatchObject({ rating_avg: 4.8, rating_users: 5 });
  });

  it('un lector con 3 reseñas cuenta una sola vez, con la más reciente', async () => {
    const book = await createBook();
    await rate(book, [5, 5, 5, 5]);
    const reader = readers[4];
    await createReview({ reader, book, rating: 1, created_at: new Date('2026-01-01') });
    await createReview({ reader, book, rating: 2, created_at: new Date('2026-02-01') });
    expect((await topRated()).body.items[0]).toMatchObject({ rating_users: 5 });
    await createReview({ reader, book, rating: 5, created_at: new Date('2026-03-01') });
    expect((await topRated()).body.items[0]).toMatchObject({ rating_avg: 5, rating_users: 5 });
  });

  it('ordena por promedio, después por lectores y después por título', async () => {
    const [b, a, many, best] = await Promise.all([
      createBook({ title: 'Bajo la rueda' }),
      createBook({ title: 'Aura' }),
      createBook({ title: 'Muchos lectores' }),
      createBook({ title: 'Zafiro' }),
    ]);
    // Todos con promedio 4 salvo Zafiro (5); Muchos lectores tiene 6 lectores y los demás, 5
    await rate(b, [4, 4, 4, 4, 4]);
    await rate(a, [4, 4, 4, 4, 4]);
    await rate(many, [4, 4, 4, 4, 4, 4]);
    await rate(best, [5, 5, 5, 5, 5]);
    expect(titles(await topRated())).toEqual([
      'Zafiro',
      'Muchos lectores',
      'Aura',
      'Bajo la rueda',
    ]);
  });

  it('las reseñas ocultas o borradas no cuentan', async () => {
    const book = await createBook();
    await rate(book, [5, 5, 5, 5, 5]);
    await Review.updateOne({ user_id: readers[0]._id }, { $set: { status: 'hidden' } });
    await recomputeBookRating(book._id);
    expect((await topRated()).body.items).toEqual([]);
    await createReview({ reader: readers[5], book, rating: 5, status: 'deleted' });
    expect((await topRated()).body.items).toEqual([]);
  });
});
