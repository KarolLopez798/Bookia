// Registro de acciones (T089; FR-052 y FR-053, T118 de V1): orden, filtro por tipo de objeto,
// actor null en las acciones del sistema, nada sensible en las entradas e inmutabilidad
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runExpiration } from '../../src/jobs/expireReservations.js';
import { AuditLog, Reservation, Review } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  PASSWORD,
  createAdmin,
  createBook,
  createGenre,
  createAuthor,
  createOffer,
  createReader,
  createReservation,
  createReview,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
const SECRET_COMMENT = 'Comentario que el registro no debe conservar';
let adminCookie;
let entries;

const asAdmin = (method, path) => request(app)[method](path).set('Cookie', adminCookie);

beforeAll(async () => {
  await startDb();
  await clearDb();
  const admin = await createAdmin({ name: 'Admin Uno' });
  adminCookie = await loginAs(app, admin);
  const reader = await createReader();
  const readerCookie = await loginAs(app, reader);
  const owner = await createStoreOwner();
  const book = await createBook({ title: 'Aura' });
  await createOffer({ store: owner.store, book });

  // Acciones de varios módulos: catálogo, contraseña, solicitud, suspensión, moderación y sistema
  const [genre, author] = await Promise.all([createGenre(), createAuthor()]);
  await asAdmin('post', '/api/books').send({
    title: 'Pedro Páramo',
    author_ids: [String(author._id)],
    genre_id: String(genre._id),
  });
  await request(app)
    .post('/api/me/password')
    .set('Cookie', readerCookie)
    .send({ current_password: PASSWORD, new_password: 'OtraClave456' });
  const applicant = await createReader();
  const application = await request(app)
    .post('/api/storeApplications')
    .set('Cookie', await loginAs(app, applicant))
    .send({
      store_name: 'Nueva',
      address: 'Centro',
      opening_hours: 'L–V 9–18',
      phone: '776 000 0000',
    });
  await asAdmin('post', `/api/storeApplications/${application.body.id}/approve`);
  const review = await createReview({ reader, book, comment: SECRET_COMMENT });
  await asAdmin('post', `/api/reviews/${review._id}/moderation`).send({ action: 'delete' });
  // Reserva pendiente ya caducada: el job la vence sin actor
  const expiring = await createReservation({ reader, store: owner.store, book });
  await Reservation.updateOne({ _id: expiring._id }, { $set: { expires_at: new Date(0) } });
  await runExpiration();
  await asAdmin('post', `/api/stores/${owner.store._id}/suspend`).send({ reason: 'Revisión' });

  entries = (await asAdmin('get', '/api/auditLogs').query({ limit: 50 })).body.items;
});
afterAll(stopDb);

describe('GET /api/auditLogs', () => {
  it('lista de la entrada más reciente a la más antigua con el actor y el objeto', async () => {
    expect(entries.length).toBeGreaterThanOrEqual(8);
    const dates = entries.map((entry) => new Date(entry.created_at).getTime());
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
    expect(entries[0]).toMatchObject({
      action: 'suspend',
      entity_type: 'store',
      user: { name: 'Admin Uno' },
    });
    expect(entries[0]).toHaveProperty('entity_label');
    expect(entries[0]).toHaveProperty('before');
  });

  it('registra las acciones de cada módulo, y las del sistema sin actor', async () => {
    const actions = entries.map((entry) => `${entry.entity_type}/${entry.action}`);
    expect(actions).toEqual(
      expect.arrayContaining([
        'book/create',
        'user/password_change',
        'store_application/approve',
        'store/create',
        'review/delete_permanent',
        'reservation/status_change',
        'store/suspend',
      ]),
    );
    const expired = entries.find(
      (entry) => entry.entity_type === 'reservation' && entry.after?.status === 'expired',
    );
    expect(expired.user).toBeNull();
  });

  it('ninguna entrada contiene contraseñas, tokens ni el texto de una reseña eliminada', async () => {
    const stored = JSON.stringify(await AuditLog.find().lean());
    for (const forbidden of ['password_hash', 'token_version', SECRET_COMMENT, 'OtraClave456']) {
      expect(stored).not.toContain(forbidden);
    }
    expect(await Review.countDocuments({ status: 'removed' })).toBe(1);
  });

  it('filtra por tipo de objeto y valida el filtro', async () => {
    const stores = await asAdmin('get', '/api/auditLogs').query({ entity_type: 'store' });
    expect(stores.body.items.length).toBeGreaterThan(0);
    expect(stores.body.items.every((entry) => entry.entity_type === 'store')).toBe(true);
    expect((await asAdmin('get', '/api/auditLogs').query({ entity_type: 'secret' })).status).toBe(
      400,
    );
  });

  it('las entradas no se pueden modificar ni borrar desde la API', async () => {
    const [entry] = entries;
    for (const method of ['put', 'patch', 'delete']) {
      const res = await asAdmin(method, `/api/auditLogs/${entry.id}`).send({ action: 'create' });
      expect(res.status).toBe(404);
    }
    expect(await AuditLog.countDocuments({ _id: entry.id })).toBe(1);
  });
});
