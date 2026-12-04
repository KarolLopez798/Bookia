// Reseñas con historial y promedio por la última reseña de cada lector (FR-041 a FR-045, US6
// escenarios 1 a 5, research V2-R10; T074)
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Book, Review } from '../../src/models/index.js';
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

const publish = (book, cookie, body) =>
  request(app).post(`/api/books/${book._id}/reviews`).set('Cookie', cookie).send(body);
const edit = (id, cookie, body) =>
  request(app).patch(`/api/reviews/${id}`).set('Cookie', cookie).send(body);
const erase = (id, cookie) => request(app).delete(`/api/reviews/${id}`).set('Cookie', cookie);
const listOf = (book, query = '') => request(app).get(`/api/books/${book._id}/reviews${query}`);

async function ratingOf(book) {
  const { rating_avg, rating_users, reviews_count } = await Book.findById(book._id).lean();
  return { rating_avg, rating_users, reviews_count };
}

describe('POST /api/books/:id/reviews', () => {
  it('rechaza calificaciones fuera de 1 a 5 y comentarios vacíos o demasiado largos', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const invalid = [
      { rating: 0, comment: 'Bien' },
      { rating: 6, comment: 'Bien' },
      { rating: 4.5, comment: 'Bien' },
      { rating: '4', comment: 'Bien' },
      { rating: 4, comment: '   ' },
      { rating: 4, comment: 'x'.repeat(2001) },
      { rating: 4 },
      { rating: 4, comment: 'Bien', user_id: MISSING_ID },
    ];
    for (const body of invalid) {
      const res = await publish(book, cookie, body);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(await Review.countDocuments()).toBe(0);
    expect((await publish(book, cookie, { rating: 1, comment: 'x'.repeat(2000) })).status).toBe(
      201,
    );
  });

  it('publica con el nombre visible y la fecha, y actualiza el promedio', async () => {
    const book = await createBook();
    const reader = await createReader({ name: 'Ana Lectora' });
    const res = await publish(book, await loginAs(app, reader), {
      rating: 4,
      comment: '  Me encantó  ',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      book_id: String(book._id),
      author: { id: String(reader._id), name: 'Ana Lectora' },
      rating: 4,
      comment: 'Me encantó',
      edited_at: null,
      is_current: true,
    });
    expect(Date.parse(res.body.created_at)).not.toBeNaN();
    expect(res.body).not.toHaveProperty('status');
    expect(await ratingOf(book)).toEqual({ rating_avg: 4, rating_users: 1, reviews_count: 1 });
  });

  it('un libro inexistente responde 404', async () => {
    const cookie = await loginAs(app, await createReader());
    const res = await request(app)
      .post(`/api/books/${MISSING_ID}/reviews`)
      .set('Cookie', cookie)
      .send({ rating: 3, comment: 'Regular' });
    expect(res.status).toBe(404);
  });

  it('solo los lectores con sesión pueden publicar', async () => {
    const book = await createBook();
    const body = { rating: 5, comment: 'Excelente' };
    expect((await request(app).post(`/api/books/${book._id}/reviews`).send(body)).status).toBe(401);
    for (const account of [(await createStoreOwner()).user, await createAdmin()]) {
      expect((await publish(book, await loginAs(app, account), body)).status).toBe(403);
    }
    expect(await Review.countDocuments()).toBe(0);
  });
});

describe('historial y promedio con la última reseña de cada lector', () => {
  it('dos reseñas del mismo lector: cuenta solo la última y la anterior queda como historial', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const first = await publish(book, cookie, { rating: 2, comment: 'Flojo' });
    const second = await publish(book, cookie, { rating: 5, comment: 'Al releerlo, genial' });

    expect(await ratingOf(book)).toEqual({ rating_avg: 5, rating_users: 1, reviews_count: 2 });
    const list = await listOf(book);
    expect(list.body.items.map(({ id, is_current }) => [id, is_current])).toEqual([
      [second.body.id, true],
      [first.body.id, false],
    ]);
  });

  it('promedia la última reseña de cada lector', async () => {
    const book = await createBook();
    const ana = await loginAs(app, await createReader());
    const luis = await loginAs(app, await createReader());
    await publish(book, ana, { rating: 2, comment: 'Primera' });
    await publish(book, luis, { rating: 5, comment: 'Genial' });
    await publish(book, ana, { rating: 4, comment: 'Segunda' });
    expect(await ratingOf(book)).toEqual({ rating_avg: 4.5, rating_users: 2, reviews_count: 3 });
  });

  it('editar la vigente recalcula; editar una anterior no cambia el promedio ni el orden', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const old = await publish(book, cookie, { rating: 2, comment: 'Antigua' });
    const current = await publish(book, cookie, { rating: 5, comment: 'Vigente' });

    const res = await edit(current.body.id, cookie, { rating: 3 });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ rating: 3, comment: 'Vigente', is_current: true });
    expect(res.body.created_at).toBe(current.body.created_at);
    expect(Date.parse(res.body.edited_at)).not.toBeNaN();
    expect((await ratingOf(book)).rating_avg).toBe(3);

    const oldEdit = await edit(old.body.id, cookie, { rating: 1, comment: 'Antigua corregida' });
    expect(oldEdit.body).toMatchObject({ rating: 1, is_current: false });
    expect(await ratingOf(book)).toEqual({ rating_avg: 3, rating_users: 1, reviews_count: 2 });
    expect((await listOf(book)).body.items.map((item) => item.id)).toEqual([
      current.body.id,
      old.body.id,
    ]);
  });

  it('borrar la vigente vuelve a contar la anterior', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const old = await publish(book, cookie, { rating: 2, comment: 'Antigua' });
    const current = await publish(book, cookie, { rating: 5, comment: 'Vigente' });

    expect((await erase(current.body.id, cookie)).status).toBe(204);
    expect(await ratingOf(book)).toEqual({ rating_avg: 2, rating_users: 1, reviews_count: 1 });
    expect((await Review.findById(current.body.id).lean()).status).toBe('deleted');
    const list = await listOf(book);
    expect(list.body.items.map(({ id, is_current }) => [id, is_current])).toEqual([
      [old.body.id, true],
    ]);
    // No se puede editar ni volver a borrar (recuperarla: reviewRestore.test.js)
    expect((await erase(current.body.id, cookie)).status).toBe(404);
    expect((await edit(current.body.id, cookie, { rating: 4 })).status).toBe(404);

    await erase(old.body.id, cookie);
    expect(await ratingOf(book)).toEqual({ rating_avg: null, rating_users: 0, reviews_count: 0 });
  });

  it('editar o borrar la reseña de otra persona responde 404 sin cambiar nada', async () => {
    const book = await createBook();
    const author = await loginAs(app, await createReader());
    const intruder = await loginAs(app, await createReader());
    const review = await publish(book, author, { rating: 5, comment: 'Mía' });

    expect((await edit(review.body.id, intruder, { rating: 1 })).status).toBe(404);
    expect((await erase(review.body.id, intruder)).status).toBe(404);
    expect(await Review.findById(review.body.id).lean()).toMatchObject({
      rating: 5,
      status: 'visible',
    });
  });

  it('PATCH exige algún campo válido y no acepta otros', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader());
    const review = await publish(book, cookie, { rating: 5, comment: 'Mía' });
    for (const body of [{}, { rating: 7 }, { comment: '' }, { status: 'visible' }]) {
      expect((await edit(review.body.id, cookie, body)).status).toBe(400);
    }
  });
});

describe('GET /api/books/:id/reviews', () => {
  it('es público y paginado, de la más reciente a la más antigua, sin borradas ni ocultas', async () => {
    const book = await createBook();
    const ids = [];
    for (const comment of ['Uno', 'Dos', 'Tres', 'Cuatro']) {
      const cookie = await loginAs(app, await createReader());
      ids.push((await publish(book, cookie, { rating: 4, comment })).body.id);
    }
    await Review.updateOne({ _id: ids[1] }, { $set: { status: 'hidden' } });
    await Review.updateOne({ _id: ids[2] }, { $set: { status: 'deleted' } });

    const all = await listOf(book);
    expect(all.status).toBe(200);
    expect(all.body.items.map((item) => item.comment)).toEqual(['Cuatro', 'Uno']);
    const firstPage = await listOf(book, '?limit=1');
    expect(firstPage.body).toMatchObject({ total: 2, total_pages: 2, limit: 1 });
    expect((await listOf(book, '?limit=1&page=2')).body.items[0].comment).toBe('Uno');
  });

  it('un libro inexistente responde 404', async () => {
    expect((await request(app).get(`/api/books/${MISSING_ID}/reviews`)).status).toBe(404);
  });
});

describe('GET /api/reviews/mine', () => {
  it('lista las propias visibles, ocultas y recuperables con el libro y su estado', async () => {
    const [aura, zorba] = [await createBook({ title: 'Aura' }), await createBook()];
    const cookie = await loginAs(app, await createReader());
    const other = await loginAs(app, await createReader());
    const hidden = await publish(aura, cookie, { rating: 3, comment: 'En revisión' });
    const removed = await publish(zorba, cookie, { rating: 1, comment: 'Borrada' });
    const visible = await publish(aura, cookie, { rating: 5, comment: 'Visible' });
    await publish(aura, other, { rating: 2, comment: 'De otra persona' });
    await Review.updateOne({ _id: hidden.body.id }, { $set: { status: 'hidden' } });
    await erase(removed.body.id, cookie);

    const res = await request(app).get('/api/reviews/mine').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items).toEqual([
      expect.objectContaining({
        id: visible.body.id,
        status: 'visible',
        is_current: true,
        book: { id: String(aura._id), title: 'Aura' },
        book_id: String(aura._id),
      }),
      expect.objectContaining({ id: removed.body.id, status: 'deleted', is_current: false }),
      expect.objectContaining({ id: hidden.body.id, status: 'hidden', is_current: false }),
    ]);
  });
});

describe('nombre visible del autor', () => {
  it('PATCH /api/me actualiza el nombre en sus reseñas', async () => {
    const book = await createBook();
    const cookie = await loginAs(app, await createReader({ name: 'Ana' }));
    await publish(book, cookie, { rating: 4, comment: 'Bien' });
    await request(app).patch('/api/me').set('Cookie', cookie).send({ name: 'Ana López' });
    expect((await listOf(book)).body.items[0].author.name).toBe('Ana López');
  });
});
