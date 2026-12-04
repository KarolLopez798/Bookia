// Moderación de reseñas (T088; FR-048 a FR-050, US7 escenarios 3 a 6): ocultar, volver a mostrar,
// eliminar y descartar, con los reportes resueltos, la calificación recalculada y la auditoría
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Book, Review, ReviewReport } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createReader,
  createReview,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let admin;
let adminCookie;
let author;
let reporters;
let book;
let review;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  admin = await createAdmin();
  adminCookie = await loginAs(app, admin);
  author = await createReader({ name: 'Ana' });
  reporters = [await createReader(), await createReader()];
  book = await createBook({ title: 'Aura' });
  review = await createReview({ reader: author, book, rating: 5, comment: 'Texto ofensivo' });
  await createReview({ reader: reporters[0], book, rating: 3 });
  for (const [index, reporter] of reporters.entries()) {
    await ReviewReport.create({
      review_id: review._id,
      reporter_id: reporter._id,
      reason: index === 0 ? 'spam' : 'offensive',
    });
  }
});
afterAll(stopDb);

const moderate = (action, extra = {}, cookie = adminCookie) =>
  request(app)
    .post(`/api/reviews/${review._id}/moderation`)
    .set('Cookie', cookie)
    .send({ action, ...extra });
const publicReviews = async () =>
  (await request(app).get(`/api/books/${book._id}/reviews`)).body.items.map((item) => item.id);
const ratingOf = async () =>
  Book.findById(book._id, { rating_avg: 1, rating_users: 1, reviews_count: 1 }).lean();
const pendingReports = () => ReviewReport.countDocuments({ status: 'pending' });

describe('GET /api/reviewReports', () => {
  it('lista los pendientes con la reseña, su libro y quién reporta', async () => {
    const res = await request(app).get('/api/reviewReports').set('Cookie', adminCookie);
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items[0]).toMatchObject({
      reason: 'spam',
      status: 'pending',
      reporter: { name: reporters[0].name },
      review: {
        id: String(review._id),
        comment: 'Texto ofensivo',
        status: 'visible',
        author: { name: 'Ana' },
        book: { id: String(book._id), title: 'Aura' },
      },
    });
  });

  it('una reseña borrada por su autor sigue en la cola sin su texto', async () => {
    await Review.updateOne({ _id: review._id }, { $set: { status: 'deleted' } });
    const res = await request(app).get('/api/reviewReports').set('Cookie', adminCookie);
    expect(res.body.items[0].review).toMatchObject({ status: 'deleted', comment: null });
    expect((await moderate('hide')).status).toBe(409);
    expect((await moderate('delete')).status).toBe(204);
    expect(await ReviewReport.countDocuments()).toBe(0);
  });
});

describe('POST /api/reviews/:id/moderation', () => {
  it('hide oculta, deja de contar, resuelve todos los reportes y el autor la ve en revisión', async () => {
    expect(await ratingOf()).toMatchObject({ rating_avg: 4, rating_users: 2, reviews_count: 2 });
    const res = await moderate('hide', { note: 'Lenguaje ofensivo' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: String(review._id), status: 'hidden' });
    expect(await publicReviews()).not.toContain(String(review._id));
    expect(await ratingOf()).toMatchObject({ rating_avg: 3, rating_users: 1, reviews_count: 1 });
    expect(await pendingReports()).toBe(0);
    const resolved = await ReviewReport.find().lean();
    expect(resolved.every((report) => report.resolution === 'hidden')).toBe(true);
    expect(resolved[0].resolution_note).toBe('Lenguaje ofensivo');

    const mine = await request(app)
      .get('/api/reviews/mine')
      .set('Cookie', await loginAs(app, author));
    expect(mine.body.items[0]).toMatchObject({ id: String(review._id), status: 'hidden' });

    const entry = await AuditLog.findOne({ action: 'hide' }).lean();
    expect(entry).toMatchObject({ entity_type: 'review', user_id: admin._id });
    expect(entry.after.moderation_note).toBe('Lenguaje ofensivo');
  });

  it('unhide la restablece y vuelve a contar', async () => {
    await moderate('hide');
    const res = await moderate('unhide');
    expect(res.body.status).toBe('visible');
    expect(await publicReviews()).toContain(String(review._id));
    expect(await ratingOf()).toMatchObject({ rating_avg: 4, rating_users: 2 });
    expect(await AuditLog.countDocuments({ action: 'unhide' })).toBe(1);
  });

  it('delete retira la reseña, resuelve sus reportes, recalcula y no audita el comentario', async () => {
    const res = await moderate('delete');
    expect(res.status).toBe(204);
    expect((await Review.findById(review._id)).status).toBe('removed');
    expect(await pendingReports()).toBe(0);
    expect(await ReviewReport.countDocuments({ resolution: 'deleted' })).toBe(2);
    expect(await publicReviews()).not.toContain(String(review._id));
    expect(await ratingOf()).toMatchObject({ rating_avg: 3, rating_users: 1, reviews_count: 1 });
    const entry = await AuditLog.findOne({ action: 'delete_permanent' }).lean();
    expect(entry.entity_id).toEqual(review._id);
    expect(entry.before).not.toHaveProperty('comment');
    expect(JSON.stringify(entry)).not.toContain('Texto ofensivo');
    expect((await moderate('unhide')).status).toBe(409);
    expect((await moderate('delete')).status).toBe(409);
  });

  it('rechaza las transiciones que no aplican', async () => {
    const unhide = await moderate('unhide');
    expect(unhide.status).toBe(409);
    expect(unhide.body.error.code).toBe('INVALID_TRANSITION');
    await moderate('hide');
    expect((await moderate('hide')).status).toBe(409);
    expect((await moderate('archive')).status).toBe(400);
    expect((await moderate('hide', { note: 'x'.repeat(501) })).status).toBe(400);
  });
});

describe('POST /api/reviewReports/:id/dismiss', () => {
  it('cierra solo ese reporte y deja la reseña visible', async () => {
    const [first] = (await request(app).get('/api/reviewReports').set('Cookie', adminCookie)).body
      .items;
    const res = await request(app)
      .post(`/api/reviewReports/${first.id}/dismiss`)
      .set('Cookie', adminCookie)
      .send({ note: 'No es spam' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'resolved',
      resolution: 'dismissed',
      resolution_note: 'No es spam',
    });
    expect(await publicReviews()).toContain(String(review._id));
    expect(await pendingReports()).toBe(1);
    expect(await AuditLog.countDocuments({ action: 'dismiss', entity_type: 'review_report' })).toBe(
      1,
    );
    const again = await request(app)
      .post(`/api/reviewReports/${first.id}/dismiss`)
      .set('Cookie', adminCookie)
      .send({});
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('REPORT_RESOLVED');

    const resolved = await request(app)
      .get('/api/reviewReports')
      .query({ status: 'resolved' })
      .set('Cookie', adminCookie);
    expect(resolved.body.items.map((item) => item.id)).toEqual([first.id]);
  });
});

describe('acceso', () => {
  it('lector y librería reciben 403; sin sesión, 401', async () => {
    const owner = await createStoreOwner();
    const forbidden = [await loginAs(app, author), await loginAs(app, owner.user)];
    for (const cookie of forbidden) {
      expect((await moderate('hide', {}, cookie)).status).toBe(403);
      expect((await request(app).get('/api/reviewReports').set('Cookie', cookie)).status).toBe(403);
    }
    expect((await request(app).get('/api/reviewReports')).status).toBe(401);
    expect(await Review.countDocuments({ status: 'hidden' })).toBe(0);
  });
});
