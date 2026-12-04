// Restaurar y recuperar reseñas (V3 T046; FR-026 a FR-029, US7)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app.js';
import { purgeDeletedReviews, startReviewPurgeJob } from '../../src/jobs/purgeDeletedReviews.js';
import { AuditLog, Book, Review } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createReader,
  createReview,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS);
let adminCookie;
let author;
let cookie;
let book;
let review;

const call = (method, path, as, body) =>
  request(app)[method](`/api${path}`).set('Cookie', as).send(body);
const moderate = (action) =>
  call('post', `/reviews/${review._id}/moderation`, adminCookie, { action });
const restore = () => call('post', `/admin/reviews/${review._id}/restore`, adminCookie);
const removed = async () => (await call('get', '/admin/reviews/removed', adminCookie)).body;
const erase = () => call('delete', `/reviews/${review._id}`, cookie);
const recover = (as = cookie) => call('post', `/reviews/${review._id}/recover`, as);
const mine = async () => (await call('get', '/reviews/mine', cookie)).body.items;
const ratingOf = () =>
  Book.findById(book._id, { _id: 0, rating_avg: 1, rating_users: 1, reviews_count: 1 }).lean();
const publicIds = async () =>
  (await request(app).get(`/api/books/${book._id}/reviews`)).body.items.map(({ id }) => id);

const WITH = { rating_avg: 4, rating_users: 2, reviews_count: 2 };
const WITHOUT = { rating_avg: 3, rating_users: 1, reviews_count: 1 };

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  adminCookie = await loginAs(app, await createAdmin());
  author = await createReader({ name: 'Ana' });
  cookie = await loginAs(app, author);
  book = await createBook({ title: 'Aura' });
  review = await createReview({ reader: author, book, rating: 5, comment: 'Mi texto' });
  await createReview({ reader: await createReader(), book, rating: 3 });
});
afterAll(stopDb);

describe('eliminada por la moderación', () => {
  it('se lista con su texto, y restaurarla la deja como estaba', async () => {
    await moderate('delete');
    expect(await ratingOf()).toEqual(WITHOUT);
    expect(await mine()).toEqual([]);
    const list = await removed();
    expect(list.total).toBe(1);
    expect(list.items[0]).toMatchObject({
      id: String(review._id),
      comment: 'Mi texto',
      rating: 5,
      author: { name: 'Ana' },
      book: { title: 'Aura' },
      status: 'removed',
    });
    expect(Date.parse(list.items[0].removed_at)).not.toBeNaN();

    const res = await restore();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'visible',
      comment: 'Mi texto',
      created_at: review.created_at.toISOString(),
    });
    expect(await ratingOf()).toEqual(WITH);
    expect(await publicIds()).toContain(String(review._id));
    expect((await removed()).total).toBe(0);
    expect((await restore()).body.error.code).toBe('NOT_REMOVED');

    const entry = await AuditLog.findOne({ action: 'restore' }).lean();
    expect(entry).toMatchObject({ before: { status: 'removed' }, after: { status: 'visible' } });
  });

  it('ninguna entrada del registro guarda el texto', async () => {
    for (const action of ['hide', 'unhide', 'delete']) await moderate(action);
    await restore();
    expect(await AuditLog.countDocuments({ entity_type: 'review' })).toBe(4);
    expect(JSON.stringify(await AuditLog.find().lean())).not.toContain('Mi texto');
  });

  it('una oculta que se elimina y se restaura vuelve a verse', async () => {
    await moderate('hide');
    await moderate('delete');
    await restore();
    expect(await Review.findById(review._id)).toMatchObject({ status: 'visible', hidden_at: null });
  });

  it('su autor no puede recuperarla, y si el libro se retira ya no existe', async () => {
    await moderate('delete');
    expect((await recover()).body.error.code).toBe('NOT_DELETED');
    await call('delete', `/books/${book._id}`, adminCookie);
    const res = await restore();
    expect(res.status).toBe(404);
    expect(res.body.error.message).toMatch(/libro/);
  });
});

describe('borrada por su autor', () => {
  it('la ve con su fecha límite, la recupera y vuelve a contar', async () => {
    await erase();
    expect(await ratingOf()).toEqual(WITHOUT);
    const [item] = await mine();
    expect(item).toMatchObject({ status: 'deleted', comment: 'Mi texto' });
    const days = (Date.parse(item.recoverable_until) - Date.now()) / DAY_MS;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThanOrEqual(30);

    const res = await recover();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'visible',
      is_current: true,
      book: { title: 'Aura' },
    });
    expect(await ratingOf()).toEqual(WITH);
    expect((await recover()).body.error.code).toBe('NOT_DELETED');
  });

  it('el administrador no puede restaurarla y otra persona no puede recuperarla', async () => {
    await erase();
    expect((await restore()).body.error.code).toBe('NOT_REMOVED');
    expect((await recover(await loginAs(app, await createReader()))).status).toBe(404);
    expect(await ratingOf()).toEqual(WITHOUT);
  });

  it('borrar y recuperar no sirve para mostrar una reseña oculta por la moderación', async () => {
    await moderate('hide');
    await erase();
    expect((await recover()).body.status).toBe('hidden');
    expect(await publicIds()).not.toContain(String(review._id));
    expect(await ratingOf()).toEqual(WITHOUT);
  });

  it('si el administrador la elimina desde un reporte, desaparece', async () => {
    await erase();
    expect((await moderate('delete')).status).toBe(204);
    expect((await recover()).status).toBe(404);
  });

  it('a los 30 días no se puede recuperar y su texto se vacía', async () => {
    await erase();
    expect(await purgeDeletedReviews()).toBe(0);
    await Review.updateOne({ _id: review._id }, { $set: { deleted_at: daysAgo(30) } });
    expect(await mine()).toEqual([]);
    expect((await recover()).body.error.code).toBe('RECOVERY_EXPIRED');
    expect(await purgeDeletedReviews()).toBe(1);
    expect((await Review.findById(review._id).lean()).comment).toBeNull();
    expect(await purgeDeletedReviews()).toBe(0);
  });

  it('el trabajo periódico vacía también las borradas antes de V3, y nunca una visible', async () => {
    await Review.updateOne({ _id: review._id }, { $set: { status: 'deleted' } });
    const job = startReviewPurgeJob({ intervalMs: 20 });
    await vi.waitFor(async () =>
      expect((await Review.findById(review._id).lean()).comment).toBeNull(),
    );
    job.stop();
    expect(await Review.countDocuments({ status: 'visible', comment: null })).toBe(0);
  });
});
