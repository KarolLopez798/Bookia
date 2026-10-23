// Reportes de reseñas por los lectores (FR-047, US7 escenarios 1 y 2; T076). La revisión y las
// decisiones del administrador llegan en M6
import request from 'supertest';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Review, ReviewReport } from '../../src/models/index.js';
import { REPORT_REASONS } from '../../src/models/ReviewReport.js';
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

async function publishedReview() {
  const book = await createBook();
  const author = await loginAs(app, await createReader());
  const res = await request(app)
    .post(`/api/books/${book._id}/reviews`)
    .set('Cookie', author)
    .send({ rating: 1, comment: 'Compra en mi web' });
  return { id: res.body.id, author };
}

const report = (id, cookie, body) =>
  request(app).post(`/api/reviews/${id}/reports`).set('Cookie', cookie).send(body);

describe('POST /api/reviews/:id/reports', () => {
  it('acepta cada motivo válido y deja el reporte pendiente de revisión', async () => {
    const review = await publishedReview();
    expect(REPORT_REASONS).toEqual([
      'harassment',
      'spam',
      'offensive',
      'false_information',
      'off_topic',
      'other',
    ]);
    for (const reason of REPORT_REASONS) {
      const cookie = await loginAs(app, await createReader());
      const body =
        reason === 'other' ? { reason, description: '  Suplanta a otra persona ' } : { reason };
      const res = await report(review.id, cookie, body);
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        review_id: review.id,
        reason,
        description: reason === 'other' ? 'Suplanta a otra persona' : null,
        status: 'pending',
      });
    }
    expect(await ReviewReport.countDocuments({ status: 'pending' })).toBe(REPORT_REASONS.length);
    // Reportar no cambia la reseña: la decisión es del administrador (M6)
    expect((await Review.findById(review.id).lean()).status).toBe('visible');
  });

  it('«Otro» exige una descripción; los motivos desconocidos y los campos extra se rechazan', async () => {
    const review = await publishedReview();
    const cookie = await loginAs(app, await createReader());
    const missing = await report(review.id, cookie, { reason: 'other' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.details[0].field).toBe('description');
    const invalid = [
      { reason: 'other', description: '   ' },
      { reason: 'other', description: 'x'.repeat(501) },
      { reason: 'aburrido' },
      {},
      { reason: 'spam', reporter_id: MISSING_ID },
    ];
    for (const body of invalid) expect((await report(review.id, cookie, body)).status).toBe(400);
    expect(await ReviewReport.countDocuments()).toBe(0);
  });

  it('nadie puede reportar su propia reseña', async () => {
    const review = await publishedReview();
    const res = await report(review.id, review.author, { reason: 'spam' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('OWN_REVIEW');
    expect(await ReviewReport.countDocuments()).toBe(0);
  });

  it('reportar dos veces la misma reseña responde 409 ALREADY_REPORTED', async () => {
    const review = await publishedReview();
    const cookie = await loginAs(app, await createReader());
    expect((await report(review.id, cookie, { reason: 'spam' })).status).toBe(201);
    const again = await report(review.id, cookie, { reason: 'offensive' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('ALREADY_REPORTED');
    expect(await ReviewReport.countDocuments()).toBe(1);
  });

  it('una reseña inexistente, borrada u oculta responde 404', async () => {
    const review = await publishedReview();
    const cookie = await loginAs(app, await createReader());
    expect((await report(MISSING_ID, cookie, { reason: 'spam' })).status).toBe(404);
    for (const status of ['hidden', 'deleted']) {
      await Review.updateOne({ _id: review.id }, { $set: { status } });
      expect((await report(review.id, cookie, { reason: 'spam' })).status).toBe(404);
    }
  });

  it('un anónimo recibe 401; una librería o un administrador, 403', async () => {
    const review = await publishedReview();
    expect(
      (await request(app).post(`/api/reviews/${review.id}/reports`).send({ reason: 'spam' }))
        .status,
    ).toBe(401);
    for (const account of [(await createStoreOwner()).user, await createAdmin()]) {
      const res = await report(review.id, await loginAs(app, account), { reason: 'spam' });
      expect(res.status).toBe(403);
    }
  });
});

describe('GET /api/config', () => {
  it('publica los motivos de reporte y el mínimo de Mejor calificados', async () => {
    const res = await request(app).get('/api/config');
    expect(res.body.min_top_rated_users).toBe(5);
    expect(res.body.report_reasons).toEqual([
      { code: 'harassment', label: 'Insultos o acoso' },
      { code: 'spam', label: 'Spam o publicidad' },
      { code: 'offensive', label: 'Contenido ofensivo o discriminatorio' },
      { code: 'false_information', label: 'Información posiblemente falsa' },
      { code: 'off_topic', label: 'No trata sobre el libro o revela el final sin aviso' },
      { code: 'other', label: 'Otro' },
    ]);
  });
});
