// Bajas en cascada con reservas activas (T060; research V2-R15 y casos límite de la spec): las
// reservas se cancelan con motivo y aviso, se liberan los contadores y se conservan las copias
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../src/app.js';
import { AuditLog, Notification, Reservation, StoreBook, User } from '../../src/models/index.js';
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
let book;
let readers;
let reservations;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  adminCookie = await loginAs(app, await createAdmin());
  owner = await createStoreOwner({ store: { name: 'La Esquina' } });
  book = await createBook({ title: 'Aura' });
  await createOffer({ store: owner.store, book, stock: 3 });
  readers = [await createReader(), await createReader()];
  reservations = [
    await createReservation({ reader: readers[0], store: owner.store, book }),
    await createReservation({ reader: readers[1], store: owner.store, book, status: 'accepted' }),
  ];
  // Una reserva ya cerrada no cambia
  await createReservation({
    reader: readers[0],
    store: owner.store,
    book,
    status: 'picked_up',
    close_reason: 'picked_up',
  });
});
afterAll(stopDb);

const asAdmin = (method, path) => request(app)[method](`/api/${path}`).set('Cookie', adminCookie);

async function expectCancelled(reason) {
  for (const [index, reservation] of reservations.entries()) {
    const final = await Reservation.findById(reservation._id).lean();
    expect(final).toMatchObject({
      status: 'cancelled',
      close_reason: reason,
      is_active: false,
      book_title: 'Aura',
      store_name: 'La Esquina',
    });
    expect((await User.findById(readers[index]._id)).active_reservations).toBe(0);
    const notice = await Notification.findOne({ user_id: readers[index]._id }).lean();
    expect(notice.type).toBe('reservation_cancelled');
  }
  expect(await Reservation.countDocuments({ status: 'picked_up' })).toBe(1);
  expect(
    await AuditLog.countDocuments({ entity_type: 'reservation', action: 'status_change' }),
  ).toBe(2);
}

describe('retirar un libro con reservas activas', () => {
  it('informa del impacto y cancela las reservas con book_removed', async () => {
    const impact = await asAdmin('get', `books/${book._id}/deletionImpact`);
    expect(impact.body).toMatchObject({ stores: 1, active_reservations: 2 });
    expect((await asAdmin('delete', `books/${book._id}`)).status).toBe(204);
    await expectCancelled('book_removed');
    expect(await StoreBook.countDocuments()).toBe(0);
    const notice = await Notification.findOne({ user_id: readers[0]._id }).lean();
    expect(notice.message).toContain('«Aura»');
  });
});

describe('retirar una tienda con reservas activas', () => {
  it('informa del impacto y cancela las reservas con store_removed', async () => {
    const impact = await asAdmin('get', `stores/${owner.store._id}/deletionImpact`);
    expect(impact.body).toEqual({ books: 1, active_reservations: 2, pending_reservations: 1 });
    expect((await asAdmin('delete', `stores/${owner.store._id}`)).status).toBe(204);
    await expectCancelled('store_removed');
    // El propietario vuelve a ser lector (decisión de M3) y el historial se conserva
    expect((await User.findById(owner.user._id)).role).toBe('user');
    expect(await Reservation.countDocuments({ store_id: owner.store._id })).toBe(3);
    const mine = await request(app)
      .get('/api/reservations/mine')
      .set('Cookie', await loginAs(app, readers[1]));
    expect(mine.body.items[0]).toMatchObject({
      status: 'cancelled',
      close_reason: 'store_removed',
      store: { name: 'La Esquina' },
    });
  });
});
