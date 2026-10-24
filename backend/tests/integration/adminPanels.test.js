// Sección Reseñas del panel (T089; FR-051, US8 escenario 4): por libro, el promedio, los lectores
// contados y el total de reseñas, con su orden, la búsqueda y la paginación
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createAuthor,
  createBook,
  createReader,
  createReview,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let adminCookie;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  adminCookie = await loginAs(app, await createAdmin());
  const readers = [await createReader(), await createReader(), await createReader()];
  const rulfo = await createAuthor('Juan Rulfo');
  const [aura, paramo, llano] = await Promise.all([
    createBook({ title: 'Aura' }),
    createBook({ title: 'Pedro Páramo', authors: [rulfo] }),
    createBook({ title: 'El llano en llamas', authors: [rulfo] }),
  ]);
  await createBook({ title: 'Sin reseñas' });
  // Aura: 3 reseñas de 2 lectores (promedio 3); Pedro Páramo: 1 reseña de 5; El llano: 2 de 4
  await createReview({ reader: readers[0], book: aura, rating: 1, created_at: new Date(1) });
  await createReview({ reader: readers[0], book: aura, rating: 2, created_at: new Date(2) });
  await createReview({ reader: readers[1], book: aura, rating: 4 });
  await createReview({ reader: readers[2], book: paramo, rating: 5 });
  await createReview({ reader: readers[0], book: llano, rating: 4 });
  await createReview({ reader: readers[1], book: llano, rating: 4 });
  await createReview({ reader: readers[2], book: llano, rating: 1, status: 'hidden' });
});
afterAll(stopDb);

const stats = (query = {}) =>
  request(app).get('/api/admin/reviewStats').query(query).set('Cookie', adminCookie);
const titles = (res) => res.body.items.map((row) => row.book.title);

describe('GET /api/admin/reviewStats', () => {
  it('por defecto ordena por número de reseñas y omite los libros sin reseñas', async () => {
    const res = await stats();
    expect(res.status).toBe(200);
    expect(titles(res)).toEqual(['Aura', 'El llano en llamas', 'Pedro Páramo']);
    expect(res.body.items[0]).toMatchObject({
      book: { title: 'Aura' },
      rating_avg: 3,
      rating_users: 2,
      reviews_count: 3,
    });
    // La reseña oculta no cuenta
    expect(res.body.items[1]).toMatchObject({ rating_avg: 4, rating_users: 2, reviews_count: 2 });
  });

  it('ordena por promedio o por título', async () => {
    expect(titles(await stats({ sort: 'rating' }))).toEqual([
      'Pedro Páramo',
      'El llano en llamas',
      'Aura',
    ]);
    expect(titles(await stats({ sort: 'title' }))).toEqual([
      'Aura',
      'El llano en llamas',
      'Pedro Páramo',
    ]);
    expect((await stats({ sort: 'favoritos' })).status).toBe(400);
  });

  it('busca por título o autor y pagina', async () => {
    expect(titles(await stats({ q: 'rulfo' }))).toEqual(['El llano en llamas', 'Pedro Páramo']);
    expect(titles(await stats({ q: 'paramo' }))).toEqual(['Pedro Páramo']);
    const second = await stats({ limit: 2, page: 2 });
    expect(titles(second)).toEqual(['Pedro Páramo']);
    expect(second.body).toMatchObject({ total: 3, total_pages: 2 });
  });
});
