// Reservas de la librería: aceptar, rechazar, cancelar y confirmar la recogida (T056; US4,
// FR-028 a FR-031 y FR-033), siempre sobre la tienda de la sesión (FR-024)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Notification, Reservation, StoreBook, User } from '../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../helpers/db.js';
import {
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
  loginAs,
} from '../helpers/factories.js';

const app = createApp();
const DAY_MS = 24 * 60 * 60 * 1000;
let owner;
let cookie;
let reader;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner({ store: { name: 'La Esquina', pickup_window_days: 5 } });
  cookie = await loginAs(app, owner.user);
  reader = await createReader({ name: 'Ana Lectora' });
  book = await createBook({ title: 'Pedro Páramo' });
  await createOffer({ store: owner.store, book, stock: 2 });
});
afterAll(stopDb);

const api = (method, path = '', as = cookie) =>
  request(app)[method](`/api/myStore/reservations${path}`).set('Cookie', as);
const offerOf = () => StoreBook.findOne({ store_id: owner.store._id, book_id: book._id }).lean();
const pending = () => createReservation({ reader, store: owner.store, book });
const accepted = () => createReservation({ reader, store: owner.store, book, status: 'accepted' });
const noticesOf = async (user) =>
  (await Notification.find({ user_id: user._id }).lean()).map((notice) => notice.type);
const auditsOf = (reservation) =>
  AuditLog.find({ entity_type: 'reservation', entity_id: reservation._id }).lean();

describe('GET /api/myStore/reservations', () => {
  it('lista las de su librería con el nombre del lector (sin correo) y filtra por estado', async () => {
    const second = await createBook({ title: 'Aura' });
    await createOffer({ store: owner.store, book: second });
    await pending();
    await createReservation({ reader, store: owner.store, book: second, status: 'accepted' });
    const other = await createStoreOwner();
    await createOffer({ store: other.store, book });
    await createReservation({ reader, store: other.store, book });

    const res = await api('get');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items[0].reader).toEqual({ name: 'Ana Lectora' });
    expect(JSON.stringify(res.body)).not.toContain(reader.email);

    const onlyAccepted = await api('get', '?status=accepted');
    expect(onlyAccepted.body.items.map((item) => item.book.title)).toEqual(['Aura']);
    expect((await api('get', '?status=perdida')).status).toBe(400);
  });
});

describe('POST /api/myStore/reservations/:id/accept', () => {
  it('retiene una unidad, fija el plazo de la librería, avisa al lector y lo audita', async () => {
    const reservation = await pending();
    const res = await api('post', `/${reservation._id}/accept`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('accepted');
    const window = new Date(res.body.pickup_deadline) - new Date(res.body.accepted_at);
    expect(Math.round(window / DAY_MS)).toBe(5);
    expect(res.body.expires_at).toBe(res.body.pickup_deadline);
    expect((await offerOf()).reserved_count).toBe(1);
    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers[0].available).toBe(1);
    expect(await noticesOf(reader)).toEqual(['reservation_accepted']);
    const [audit] = await auditsOf(reservation);
    expect(audit).toMatchObject({ action: 'status_change', user_id: owner.user._id });
    expect(audit.before.status).toBe('pending');
    expect(audit.after.status).toBe('accepted');
  });

  it('sin existencias responde 409 OUT_OF_STOCK y la reserva sigue pendiente', async () => {
    const reservation = await pending();
    await StoreBook.updateOne({ store_id: owner.store._id }, { reserved_count: 2 });
    const res = await api('post', `/${reservation._id}/accept`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');
    expect((await Reservation.findById(reservation._id)).status).toBe('pending');
    expect((await offerOf()).reserved_count).toBe(2);
    expect(await noticesOf(reader)).toEqual([]);
    expect(await auditsOf(reservation)).toHaveLength(0);
  });

  it('una reserva que no está pendiente responde 409 INVALID_TRANSITION', async () => {
    const reservation = await accepted();
    const res = await api('post', `/${reservation._id}/accept`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
    expect((await offerOf()).reserved_count).toBe(1);
  });
});

describe('POST /api/myStore/reservations/:id/reject', () => {
  it('rechaza una pendiente con una nota opcional y avisa al lector', async () => {
    const first = await pending();
    const res = await api('post', `/${first._id}/reject`).send({ note: 'Ejemplar dañado' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'rejected',
      close_reason: 'store_rejected',
      close_note: 'Ejemplar dañado',
    });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    expect(await noticesOf(reader)).toEqual(['reservation_rejected']);
    expect(await auditsOf(first)).toHaveLength(1);

    const second = await pending();
    const noNote = await api('post', `/${second._id}/reject`);
    expect(noNote.body).toMatchObject({ status: 'rejected', close_note: null });
    expect((await api('post', `/${second._id}/reject`)).status).toBe(409);
    const long = await pending();
    expect((await api('post', `/${long._id}/reject`).send({ note: 'x'.repeat(501) })).status).toBe(
      400,
    );
  });
});

describe('POST /api/myStore/reservations/:id/cancel', () => {
  it('exige un motivo, solo cancela aceptadas y libera la unidad', async () => {
    const reservation = await accepted();
    const noNote = await api('post', `/${reservation._id}/cancel`).send({});
    expect(noNote.status).toBe(400);
    expect((await api('post', `/${reservation._id}/cancel`).send({ note: '  ' })).status).toBe(400);

    const res = await api('post', `/${reservation._id}/cancel`).send({ note: 'Se perdió' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'cancelled',
      close_reason: 'store_cancelled',
      close_note: 'Se perdió',
    });
    expect((await offerOf()).reserved_count).toBe(0);
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    expect(await noticesOf(reader)).toEqual(['reservation_cancelled']);
    expect(await auditsOf(reservation)).toHaveLength(1);

    const stillPending = await pending();
    const invalid = await api('post', `/${stillPending._id}/cancel`).send({ note: 'No' });
    expect(invalid.status).toBe(409);
    expect(invalid.body.error.code).toBe('INVALID_TRANSITION');
  });
});

describe('POST /api/myStore/reservations/:id/pickup', () => {
  it('confirma la recogida: stock −1 y reserved_count −1, y lo audita', async () => {
    const reservation = await accepted();
    const res = await api('post', `/${reservation._id}/pickup`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'picked_up', close_reason: 'picked_up' });
    expect(await offerOf()).toMatchObject({ stock: 1, reserved_count: 0 });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    expect(await auditsOf(reservation)).toHaveLength(1);
    const again = await api('post', `/${reservation._id}/pickup`);
    expect(again.status).toBe(409);
    expect((await offerOf()).stock).toBe(1);
  });

  it('una pendiente no se puede recoger: 409 INVALID_TRANSITION', async () => {
    const reservation = await pending();
    const res = await api('post', `/${reservation._id}/pickup`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_TRANSITION');
    expect(await offerOf()).toMatchObject({ stock: 2, reserved_count: 0 });
  });
});

describe('inventario con reservas (FR-022)', () => {
  it('no se puede retirar un libro con reservas pendientes; sí cuando se cierran', async () => {
    const reservation = await pending();
    const remove = () =>
      request(app).delete(`/api/myStore/books/${book._id}`).set('Cookie', cookie);
    const blocked = await remove();
    expect(blocked.status).toBe(409);
    expect(blocked.body.error).toMatchObject({
      code: 'HAS_ACTIVE_RESERVATIONS',
      message: 'No se puede retirar: hay 1 reserva activa',
    });
    expect(await StoreBook.countDocuments()).toBe(1);
    await api('post', `/${reservation._id}/reject`);
    expect((await remove()).status).toBe(204);
  });
});

describe('aislamiento entre librerías (FR-024)', () => {
  it('la librería B no ve ni puede actuar sobre las reservas de A (404)', async () => {
    const reservation = await pending();
    const other = await createStoreOwner();
    const otherCookie = await loginAs(app, other.user);
    expect((await api('get', '', otherCookie)).body.total).toBe(0);
    for (const action of ['accept', 'reject', 'pickup']) {
      expect((await api('post', `/${reservation._id}/${action}`, otherCookie)).status).toBe(404);
    }
    const cancelled = await api('post', `/${reservation._id}/cancel`, otherCookie).send({
      note: 'Intento',
    });
    expect(cancelled.status).toBe(404);
    expect((await Reservation.findById(reservation._id)).status).toBe('pending');
  });
});
