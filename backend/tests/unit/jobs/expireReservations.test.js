// Vencimiento automático de las reservas (T058; FR-032, SC-006, research V2-R8), con la base en
// memoria: el job, su idempotencia y el vencimiento al leer
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../../src/app.js';
import { runExpiration, startExpirationJob } from '../../../src/jobs/expireReservations.js';
import { AuditLog, Notification, Reservation, StoreBook, User } from '../../../src/models/index.js';
import { clearDb, startDb, stopDb } from '../../helpers/db.js';
import {
  createBook,
  createOffer,
  createReader,
  createReservation,
  createStoreOwner,
  loginAs,
} from '../../helpers/factories.js';

const DAY_MS = 24 * 60 * 60 * 1000;
let owner;
let reader;
let book;

beforeAll(startDb);
beforeEach(async () => {
  await clearDb();
  owner = await createStoreOwner();
  reader = await createReader();
  book = await createBook();
  await createOffer({ store: owner.store, book, stock: 2 });
});
afterEach(() => vi.useRealTimers());
afterAll(stopDb);

const offerOf = () => StoreBook.findOne({ store_id: owner.store._id, book_id: book._id }).lean();

describe('runExpiration', () => {
  it('vence una pendiente de más de 7 días sin tocar el stock', async () => {
    const reservation = await createReservation({ reader, store: owner.store, book });
    expect(await runExpiration()).toBe(0);
    const expired = await runExpiration(new Date(Date.now() + 8 * DAY_MS));
    expect(expired).toBe(1);
    const final = await Reservation.findById(reservation._id).lean();
    expect(final).toMatchObject({
      status: 'expired',
      close_reason: 'pending_expired',
      is_active: false,
      expires_at: null,
      closed_by: null,
    });
    expect(await offerOf()).toMatchObject({ stock: 2, reserved_count: 0 });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
    const notices = await Notification.find({ type: 'reservation_expired' }).lean();
    expect(notices.map((notice) => String(notice.user_id)).sort()).toEqual(
      [String(reader._id), String(owner.user._id)].sort(),
    );
  });

  it('vence una aceptada fuera de plazo y libera la unidad', async () => {
    const past = new Date(Date.now() - 1000);
    const reservation = await createReservation({
      reader,
      store: owner.store,
      book,
      status: 'accepted',
      expires_at: past,
      pickup_deadline: past,
    });
    expect((await offerOf()).reserved_count).toBe(1);
    expect(await runExpiration()).toBe(1);
    const final = await Reservation.findById(reservation._id).lean();
    expect(final).toMatchObject({ status: 'expired', close_reason: 'pickup_expired' });
    // La fecha límite se conserva como historial
    expect(final.pickup_deadline).toEqual(past);
    expect(await offerOf()).toMatchObject({ stock: 2, reserved_count: 0 });
  });

  it('ejecutado dos veces produce una sola transición y una sola auditoría del sistema', async () => {
    const reservation = await createReservation({ reader, store: owner.store, book });
    const later = new Date(Date.now() + 8 * DAY_MS);
    expect(await runExpiration(later)).toBe(1);
    expect(await runExpiration(later)).toBe(0);
    const audits = await AuditLog.find({ entity_id: reservation._id }).lean();
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({ action: 'status_change', user_id: null });
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
  });

  it('procesa más de un lote de 100', async () => {
    const past = new Date(Date.now() - 1000);
    // Libros distintos para respetar el índice único de reservas activas; las pendientes no
    // tocan el stock, así que no hace falta que existan
    const docs = Array.from({ length: 105 }, (_, index) => ({
      user_id: reader._id,
      book_id: new mongoose.Types.ObjectId(),
      store_id: owner.store._id,
      book_title: `Libro ${index}`,
      store_name: owner.store.name,
      store_address: owner.store.address,
      price_cents: 100,
      expires_at: past,
    }));
    await Reservation.insertMany(docs);
    await User.updateOne({ _id: reader._id }, { active_reservations: 5 });
    expect(await runExpiration()).toBe(105);
    expect(await Reservation.countDocuments({ status: 'expired' })).toBe(105);
    // El contador del lector nunca baja de 0 (decremento condicional)
    expect((await User.findById(reader._id)).active_reservations).toBe(0);
  }, 60000);
});

describe('startExpirationJob', () => {
  it('ejecuta el vencimiento en cada intervalo y se detiene', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const reservation = await createReservation({
      reader,
      store: owner.store,
      book,
      expires_at: new Date(Date.now() - 1000),
    });
    const job = startExpirationJob({ intervalMs: 1000 });
    await vi.advanceTimersByTimeAsync(1000);
    await vi.waitFor(
      async () => expect((await Reservation.findById(reservation._id)).status).toBe('expired'),
      { timeout: 10000 },
    );
    job.stop();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('vencimiento al leer (research V2-R8)', () => {
  it('GET /reservations/mine nunca muestra como activa una reserva vencida', async () => {
    const app = createApp();
    await createReservation({
      reader,
      store: owner.store,
      book,
      expires_at: new Date(Date.now() - 1000),
    });
    const res = await request(app)
      .get('/api/reservations/mine')
      .set('Cookie', await loginAs(app, reader));
    expect(res.body.items[0]).toMatchObject({ status: 'expired', close_reason: 'pending_expired' });
  });
});
