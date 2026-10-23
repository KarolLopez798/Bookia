// Consistencia de los resúmenes de Book (SC-007, FR-045; T075): 200 operaciones aleatorias con
// semilla fija sobre 3 libros y 8 lectores, y al final rating_avg, rating_users, reviews_count y
// favorites_count iguales a un recálculo independiente hecho en la propia prueba
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Book, Favorite, Review } from '../../src/models/index.js';
import { recomputeBookRating } from '../../src/services/ratingService.js';
import { runInTransaction } from '../../src/services/transaction.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import { createBook, createReader, loginAs } from '../helpers/factories.js';

const app = createApp();
const OPERATIONS = 200;
const SEED = 20261022;
const OPERATION_KINDS = [
  'create',
  'create',
  'edit',
  'delete',
  'hide',
  'unhide',
  'favorite',
  'unfavorite',
];

/** Generador pseudoaleatorio mulberry32: la misma semilla repite la misma secuencia. */
function mulberry32(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const books = [];
const readers = [];

beforeAll(async () => {
  await startDb();
  await clearDb();
  for (let i = 0; i < 3; i += 1) books.push(await createBook());
  for (let i = 0; i < 8; i += 1) {
    const user = await createReader();
    readers.push({ user, cookie: await loginAs(app, user) });
  }
});
afterAll(stopDb);

/** Moderación simulada (la de verdad llega en M6): cambia el estado y recalcula en transacción. */
const moderate = (review, status) =>
  runInTransaction(async (session) => {
    await Review.updateOne({ _id: review._id }, { $set: { status } }, { session });
    await recomputeBookRating(review.book_id, session);
  });

// ¿Es `a` más reciente que `b`? Por fecha de publicación y, a igual fecha, por orden de creación
const isNewer = (a, b) =>
  a.created_at > b.created_at ||
  (a.created_at.getTime() === b.created_at.getTime() && String(a._id) > String(b._id));

/** Recálculo independiente de los resúmenes de un libro a partir de los documentos. */
async function expectedSummary(bookId) {
  const visible = (await Review.find({ book_id: bookId }).lean()).filter(
    (review) => review.status === 'visible',
  );
  const latest = new Map();
  for (const review of visible) {
    const key = String(review.user_id);
    if (!latest.has(key) || isNewer(review, latest.get(key))) latest.set(key, review);
  }
  const ratings = [...latest.values()].map((review) => review.rating);
  return {
    rating_avg: ratings.length
      ? ratings.reduce((sum, value) => sum + value, 0) / ratings.length
      : null,
    rating_users: ratings.length,
    reviews_count: visible.length,
    favorites_count: await Favorite.countDocuments({ book_id: bookId }),
  };
}

describe('consistencia de los resúmenes de Book', () => {
  it(`${OPERATIONS} operaciones aleatorias dejan los resúmenes iguales al recálculo`, async () => {
    const random = mulberry32(SEED);
    const pick = (list) => list[Math.floor(random() * list.length)];
    const rating = () => 1 + Math.floor(random() * 5);
    const done = {};

    async function run(kind, reader, book) {
      if (kind === 'create') {
        const res = await request(app)
          .post(`/api/books/${book._id}/reviews`)
          .set('Cookie', reader.cookie)
          .send({ rating: rating(), comment: `Reseña ${random().toString(36).slice(2)}` });
        return res.status === 201;
      }
      if (kind === 'favorite' || kind === 'unfavorite') {
        const method = kind === 'favorite' ? 'put' : 'delete';
        const res = await request(app)
          [method](`/api/favorites/${book._id}`)
          .set('Cookie', reader.cookie);
        return res.status === 204;
      }
      if (kind === 'hide' || kind === 'unhide') {
        const from = kind === 'hide' ? 'visible' : 'hidden';
        const candidates = await Review.find({ status: from }).sort({ _id: 1 }).lean();
        if (candidates.length === 0) return false;
        await moderate(pick(candidates), kind === 'hide' ? 'hidden' : 'visible');
        return true;
      }
      // edit y delete: sobre una reseña propia que siga existiendo para su autor (no borrada)
      const own = (await Review.find({ user_id: reader.user._id }).sort({ _id: 1 }).lean()).filter(
        (review) => review.status !== 'deleted',
      );
      if (own.length === 0) return false;
      const target = pick(own);
      const req =
        kind === 'edit'
          ? request(app)
              .patch(`/api/reviews/${target._id}`)
              .send(
                random() < 0.5 ? { rating: rating() } : { rating: rating(), comment: 'Editada' },
              )
          : request(app).delete(`/api/reviews/${target._id}`);
      const res = await req.set('Cookie', reader.cookie);
      return res.status === (kind === 'edit' ? 200 : 204);
    }

    for (let i = 0; i < OPERATIONS; i += 1) {
      const kind = pick(OPERATION_KINDS);
      const applied = await run(kind, pick(readers), pick(books));
      if (applied) done[kind] = (done[kind] ?? 0) + 1;
    }

    // La secuencia ejercita todos los tipos de operación
    expect(Object.keys(done).sort()).toEqual(
      ['create', 'delete', 'edit', 'favorite', 'hide', 'unfavorite', 'unhide'].sort(),
    );
    for (const book of books) {
      const expected = await expectedSummary(book._id);
      const stored = await Book.findById(book._id).lean();
      expect(stored.rating_users).toBe(expected.rating_users);
      expect(stored.reviews_count).toBe(expected.reviews_count);
      expect(stored.favorites_count).toBe(expected.favorites_count);
      if (expected.rating_avg === null) expect(stored.rating_avg).toBeNull();
      else expect(stored.rating_avg).toBeCloseTo(expected.rating_avg, 10);
    }
    // Hay datos de verdad que comparar (no solo libros vacíos)
    const totals = await Book.find().lean();
    expect(totals.some((book) => book.rating_users > 1)).toBe(true);
  }, 120000);
});
