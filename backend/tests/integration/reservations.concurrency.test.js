// Concurrencia de las reservas (T057, SC-005 y casos límite de la spec): nunca hay más unidades
// retenidas que stock y cada unidad se libera o se descuenta una sola vez
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { runExpiration } from '../../src/jobs/expireReservations.js';
import { AuditLog, Reservation, StoreBook, User } from '../../src/models/index.js';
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
let owner;
let storeCookie;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner();
  storeCookie = await loginAs(app, owner.user);
  book = await createBook();
});
afterAll(stopDb);

const storeAction = (reservation, action) =>
  request(app)
    .post(`/api/myStore/reservations/${reservation._id}/${action}`)
    .set('Cookie', storeCookie);
const offerOf = () => StoreBook.findOne({ store_id: owner.store._id, book_id: book._id }).lean();

describe('aceptaciones simultáneas', () => {
  it('20 aceptaciones sobre la última unidad: una 200 y 19 OUT_OF_STOCK (SC-005)', async () => {
    await createOffer({ store: owner.store, book, stock: 1 });
    const reservations = [];
    for (let i = 0; i < 20; i += 1) {
      const reader = await createReader();
      reservations.push(await createReservation({ reader, store: owner.store, book }));
    }

    const responses = await Promise.all(
      reservations.map((reservation) => storeAction(reservation, 'accept')),
    );
    expect(responses.filter((res) => res.status === 200)).toHaveLength(1);
    const rejected = responses.filter(
      (res) => res.status === 409 && res.body.error.code === 'OUT_OF_STOCK',
    );
    expect(rejected).toHaveLength(19);
    expect((await offerOf()).reserved_count).toBe(1);
    expect(await Reservation.countDocuments({ status: 'accepted' })).toBe(1);
    expect(await Reservation.countDocuments({ status: 'pending' })).toBe(19);
  }, 120000);
});

describe('cierres simultáneos de una reserva aceptada', () => {
  it('cancelación del lector y recogida a la vez: un solo estado final y contadores coherentes', async () => {
    await createOffer({ store: owner.store, book, stock: 2 });
    const reader = await createReader();
    const readerCookie = await loginAs(app, reader);
    const reservation = await createReservation({
      reader,
      store: owner.store,
      book,
      status: 'accepted',
    });

    const [cancel, pickup] = await Promise.all([
      request(app).post(`/api/reservations/${reservation._id}/cancel`).set('Cookie', readerCookie),
      storeAction(reservation, 'pickup'),
    ]);
    expect([cancel.status, pickup.status].sort()).toEqual([200, 409]);
    const final = await Reservation.findById(reservation._id).lean();
    const offer = await offerOf();
    expect(['cancelled', 'picked_up']).toContain(final.status);
    expect(offer.stock).toBe(final.status === 'cancelled' ? 2 : 1);
    expect(offer.reserved_count).toBe(0);
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
  });

  it('vencimiento y recogida a la vez: la unidad se libera o se descuenta una sola vez', async () => {
    await createOffer({ store: owner.store, book, stock: 2 });
    const reader = await createReader();
    const past = new Date(Date.now() - 60 * 1000);
    const reservation = await createReservation({
      reader,
      store: owner.store,
      book,
      status: 'accepted',
      expires_at: past,
      pickup_deadline: past,
    });

    const [, pickup] = await Promise.all([runExpiration(), storeAction(reservation, 'pickup')]);
    const final = await Reservation.findById(reservation._id).lean();
    const offer = await offerOf();
    expect(['expired', 'picked_up']).toContain(final.status);
    expect(pickup.status).toBe(final.status === 'expired' ? 409 : 200);
    expect(offer.stock).toBe(final.status === 'expired' ? 2 : 1);
    expect(offer.reserved_count).toBe(0);
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    expect(
      await AuditLog.countDocuments({ entity_type: 'reservation', entity_id: reservation._id }),
    ).toBe(1);
  });
});
