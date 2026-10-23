// Suspensión y reactivación de librerías (T059; FR-036 a FR-038, D7, US8 escenarios 2 y 3)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import {
  AuditLog,
  Book,
  Notification,
  Reservation,
  StoreBook,
  User,
} from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createAdmin,
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
let adminCookie;
let owner;
let ownerCookie;
let reader;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  adminCookie = await loginAs(app, await createAdmin());
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  ownerCookie = await loginAs(app, owner.user);
  reader = await createReader();
  book = await createBook({ title: 'Aura' });
  await createOffer({ store: owner.store, book, stock: 3, price: 15000 });
});
afterAll(stopDb);

const admin = (action, body) =>
  request(app)
    .post(`/api/stores/${owner.store._id}/${action}`)
    .set('Cookie', adminCookie)
    .send(body);
const asStore = (method, path) =>
  request(app)[method](`/api/myStore${path}`).set('Cookie', ownerCookie);

describe('POST /api/stores/:id/suspend', () => {
  it('rechaza las pendientes, mantiene las aceptadas y bloquea las escrituras', async () => {
    const pending = await createReservation({ reader, store: owner.store, book });
    const otherReader = await createReader();
    const accepted = await createReservation({
      reader: otherReader,
      store: owner.store,
      book,
      status: 'accepted',
    });

    const impact = await request(app)
      .get(`/api/stores/${owner.store._id}/deletionImpact`)
      .set('Cookie', adminCookie);
    expect(impact.body).toEqual({ books: 1, active_reservations: 2, pending_reservations: 1 });

    const res = await admin('suspend', { reason: 'Revisión de precios' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'suspended',
      suspension_reason: 'Revisión de precios',
    });

    // D7: la pendiente se rechaza con el motivo de suspensión y se avisa al lector
    expect(await Reservation.findById(pending._id).lean()).toMatchObject({
      status: 'rejected',
      close_reason: 'store_suspended',
      is_active: false,
    });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    const notice = await Notification.findOne({ user_id: reader._id }).lean();
    expect(notice.type).toBe('reservation_rejected');
    const ownerNotice = await Notification.findOne({ user_id: owner.user._id }).lean();
    expect(ownerNotice).toMatchObject({ type: 'store_suspended', link: '/store' });
    // La aceptada sigue vigente con su unidad retenida
    expect((await Reservation.findById(accepted._id)).status).toBe('accepted');
    expect((await StoreBook.findOne({ store_id: owner.store._id })).reserved_count).toBe(1);

    // La ficha pública ya no muestra la tienda y los resúmenes la excluyen (FR-036)
    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers).toEqual([]);
    expect((await Book.findById(book._id)).min_price_cents).toBeNull();
    const reserve = await request(app)
      .post('/api/reservations')
      .set('Cookie', await loginAs(app, await createReader()))
      .send({ book_id: String(book._id), store_id: String(owner.store._id) });
    expect(reserve.status).toBe(404);

    // Escrituras bloqueadas, salvo confirmar recogidas
    const blocked = await Promise.all([
      asStore('patch', `/books/${book._id}`).send({ stock: 9 }),
      asStore('post', `/reservations/${pending._id}/accept`),
      asStore('post', `/reservations/${pending._id}/reject`),
      asStore('post', `/reservations/${accepted._id}/cancel`).send({ note: 'No' }),
    ]);
    for (const blockedRes of blocked) {
      expect(blockedRes.status).toBe(403);
      expect(blockedRes.body.error.code).toBe('STORE_SUSPENDED');
    }
    expect((await asStore('get', '/reservations')).body.total).toBe(2);
    const pickup = await asStore('post', `/reservations/${accepted._id}/pickup`);
    expect(pickup.status).toBe(200);
    expect(await StoreBook.findOne({ store_id: owner.store._id }).lean()).toMatchObject({
      stock: 2,
      reserved_count: 0,
    });

    const audits = await AuditLog.find({ entity_type: 'store', action: 'suspend' }).lean();
    expect(audits).toHaveLength(1);
    expect(audits[0].after.suspension_reason).toBe('Revisión de precios');
    expect(
      await AuditLog.countDocuments({ entity_type: 'reservation', entity_id: pending._id }),
    ).toBe(1);
  });

  it('exige un motivo y no suspende dos veces', async () => {
    expect((await admin('suspend', {})).status).toBe(400);
    expect((await admin('suspend', { reason: '   ' })).status).toBe(400);
    expect((await admin('suspend', { reason: 'x'.repeat(501) })).status).toBe(400);
    expect((await admin('suspend', { reason: 'Revisión' })).status).toBe(200);
    const again = await admin('suspend', { reason: 'Otra vez' });
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
    const missing = await request(app)
      .post('/api/stores/64b000000000000000000000/suspend')
      .set('Cookie', adminCookie)
      .send({ reason: 'X' });
    expect(missing.status).toBe(404);
  });
});

describe('POST /api/stores/:id/activate', () => {
  it('restablece la gestión y la ficha pública sin borrar el historial', async () => {
    const pending = await createReservation({ reader, store: owner.store, book });
    await admin('suspend', { reason: 'Revisión' });
    const res = await admin('activate');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'active', suspension_reason: null });

    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers).toHaveLength(1);
    expect((await Book.findById(book._id)).min_price_cents).toBe(15000);
    expect((await asStore('patch', `/books/${book._id}`).send({ stock: 5 })).status).toBe(200);
    // El historial de reservas sigue intacto (FR-038)
    expect((await Reservation.findById(pending._id)).status).toBe('rejected');
    expect((await asStore('get', '/reservations')).body.total).toBe(1);
    expect(await AuditLog.countDocuments({ entity_type: 'store', action: 'activate' })).toBe(1);
    expect((await admin('activate')).status).toBe(409);
  });
});
