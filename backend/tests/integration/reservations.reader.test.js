// Reservas del lector: solicitar, consultar y cancelar (T055; US4, FR-026, FR-027, FR-031 y FR-033)
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { Notification, Reservation, Store, StoreBook, User } from '../../src/models/index.js';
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
let reader;
let cookie;
let owner;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  reader = await createReader();
  cookie = await loginAs(app, reader);
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  book = await createBook({ title: 'Pedro Páramo' });
  await createOffer({ store: owner.store, book, stock: 2, price: 18900 });
});
afterAll(stopDb);

const reserve = (body, as = cookie) =>
  request(app).post('/api/reservations').set('Cookie', as).send(body);
const bodyFor = (target = book, store = owner.store) => ({
  book_id: String(target._id),
  store_id: String(store._id),
});
const offerOf = () => StoreBook.findOne({ store_id: owner.store._id, book_id: book._id }).lean();
const activeOf = async (user = reader) => (await User.findById(user._id)).active_reservations;
const cancel = (id, as = cookie) =>
  request(app).post(`/api/reservations/${id}/cancel`).set('Cookie', as).send({});

describe('POST /api/reservations', () => {
  it('crea una reserva pendiente con el precio y las copias, sin retener stock', async () => {
    const res = await reserve(bodyFor());
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      book: { id: String(book._id), title: 'Pedro Páramo' },
      store: { id: String(owner.store._id), name: 'La Esquina', address: owner.store.address },
      price_cents: 18900,
      status: 'pending',
      accepted_at: null,
      pickup_deadline: null,
      closed_at: null,
      close_reason: null,
      close_note: null,
    });
    // Una pendiente vence a los 7 días sin respuesta (FR-032)
    const ttl = new Date(res.body.expires_at) - new Date(res.body.created_at);
    expect(Math.round(ttl / DAY_MS)).toBe(7);
    // La solicitud no retiene existencias (FR-029)
    expect((await offerOf()).reserved_count).toBe(0);
    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers[0].available).toBe(2);
    expect(await activeOf()).toBe(1);
    // Se avisa a la librería de la solicitud nueva (FR-034)
    const notice = await Notification.findOne({ user_id: owner.user._id }).lean();
    expect(notice).toMatchObject({ type: 'reservation_requested', link: '/store/reservations' });
  });

  it('conserva el precio del momento aunque la librería lo cambie después', async () => {
    const res = await reserve(bodyFor());
    await StoreBook.updateOne({ store_id: owner.store._id }, { store_price_cents: 25000 });
    const mine = await request(app).get('/api/reservations/mine').set('Cookie', cookie);
    expect(mine.body.items[0]).toMatchObject({ id: res.body.id, price_cents: 18900 });
  });

  it('responde 404 si la librería no tiene el libro o está suspendida', async () => {
    const other = await createBook();
    expect((await reserve(bodyFor(other))).status).toBe(404);
    await Store.updateOne({ _id: owner.store._id }, { status: 'suspended' });
    expect((await reserve(bodyFor())).status).toBe(404);
    expect(await Reservation.countDocuments()).toBe(0);
    expect(await activeOf()).toBe(0);
  });

  it('responde 409 OUT_OF_STOCK sin unidades disponibles y no crea nada (FR-026)', async () => {
    await StoreBook.updateOne({ store_id: owner.store._id }, { reserved_count: 2 });
    const res = await reserve(bodyFor());
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OUT_OF_STOCK');
    expect(await Reservation.countDocuments()).toBe(0);
    expect((await offerOf()).reserved_count).toBe(2);
    expect(await activeOf()).toBe(0);
  });

  it('impide duplicar la reserva y pasar de 5 activas (FR-027)', async () => {
    expect((await reserve(bodyFor())).status).toBe(201);
    const duplicate = await reserve(bodyFor());
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('DUPLICATE_RESERVATION');
    for (let i = 0; i < 4; i += 1) {
      const other = await createBook();
      await createOffer({ store: owner.store, book: other });
      expect((await reserve(bodyFor(other))).status).toBe(201);
    }
    const sixth = await createBook();
    await createOffer({ store: owner.store, book: sixth });
    const limit = await reserve(bodyFor(sixth));
    expect(limit.status).toBe(409);
    expect(limit.body.error.code).toBe('RESERVATION_LIMIT');
    expect(await activeOf()).toBe(5);
    expect(await Reservation.countDocuments()).toBe(5);
  });

  it('valida el cuerpo con un esquema estricto (sin precio ni lector del cliente)', async () => {
    expect((await reserve({ book_id: String(book._id) })).status).toBe(400);
    expect((await reserve({ ...bodyFor(), price_cents: 1 })).status).toBe(400);
    expect((await reserve({ ...bodyFor(), user_id: String(owner.user._id) })).status).toBe(400);
    expect((await reserve({ book_id: 'x', store_id: 'y' })).status).toBe(400);
  });
});

describe('POST /api/reservations/:id/cancel', () => {
  it('cancela una pendiente sin tocar el stock y avisa a la librería', async () => {
    const { body: created } = await reserve(bodyFor());
    const res = await cancel(created.id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'cancelled',
      close_reason: 'user_cancelled',
      expires_at: null,
    });
    expect(res.body.closed_at).not.toBeNull();
    expect((await offerOf()).reserved_count).toBe(0);
    expect(await activeOf()).toBe(0);
    const notices = await Notification.find({ user_id: owner.user._id }).lean();
    expect(notices.map((notice) => notice.type).sort()).toEqual([
      'reservation_cancelled',
      'reservation_requested',
    ]);
  });

  it('cancela una aceptada y libera la unidad (FR-030)', async () => {
    const accepted = await createReservation({
      reader,
      store: owner.store,
      book,
      status: 'accepted',
    });
    expect((await offerOf()).reserved_count).toBe(1);
    const res = await cancel(accepted._id);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'cancelled', close_reason: 'user_cancelled' });
    // pickup_deadline se conserva como historial
    expect(res.body.pickup_deadline).not.toBeNull();
    expect((await offerOf()).reserved_count).toBe(0);
    expect(await activeOf()).toBe(0);
    const detail = await request(app).get(`/api/books/${book._id}`);
    expect(detail.body.offers[0].available).toBe(2);
  });

  it('la reserva de otro lector da 404 y cancelar dos veces da 409 INVALID_TRANSITION', async () => {
    const other = await createReader();
    const foreign = await createReservation({ reader: other, store: owner.store, book });
    expect((await cancel(foreign._id)).status).toBe(404);
    expect((await Reservation.findById(foreign._id)).status).toBe('pending');

    const { body: created } = await reserve(bodyFor());
    expect((await cancel(created.id)).status).toBe(200);
    const again = await cancel(created.id);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_TRANSITION');
    expect(await activeOf()).toBe(0);
  });
});

describe('GET /api/reservations/mine', () => {
  it('lista solo las suyas, de la más reciente a la más antigua, y filtra por estado', async () => {
    const second = await createBook({ title: 'El llano en llamas' });
    await createOffer({ store: owner.store, book: second });
    const older = await createReservation({
      reader,
      store: owner.store,
      book,
      status: 'cancelled',
      close_reason: 'user_cancelled',
      created_at: new Date(Date.now() - DAY_MS),
    });
    const newer = await createReservation({ reader, store: owner.store, book: second });
    await createReservation({ reader: await createReader(), store: owner.store, book });

    const res = await request(app).get('/api/reservations/mine').set('Cookie', cookie);
    expect(res.status).toBe(200);
    expect(res.body.items.map((item) => item.id)).toEqual([String(newer._id), String(older._id)]);
    expect(res.body).toMatchObject({ page: 1, total: 2, total_pages: 1 });

    const pending = await request(app)
      .get('/api/reservations/mine?status=pending')
      .set('Cookie', cookie);
    expect(pending.body.items.map((item) => item.book.title)).toEqual(['El llano en llamas']);
    const invalid = await request(app)
      .get('/api/reservations/mine?status=perdida')
      .set('Cookie', cookie);
    expect(invalid.status).toBe(400);
  });
});
