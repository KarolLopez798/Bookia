// Reservas (research V2-R7 y V2-R8): solicitud, transiciones condicionales, vencimiento y cierres
// en cascada. Las funciones con `session` se ejecutan en la transacción del llamante; cada
// transición es una actualización condicional sobre el estado de origen
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { Book } from '../models/Book.js';
import { Reservation } from '../models/Reservation.js';
import { Store } from '../models/Store.js';
import { StoreBook, availableOf, listedOfferFilter } from '../models/StoreBook.js';
import { User } from '../models/User.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { notify } from './notificationService.js';
import { refreshBookOffers } from './offerStatsService.js';
import {
  ACTIONS,
  DAY_MS,
  changesFor,
  effectsOf,
  noticesFor,
  requestNotice,
  resolveAction,
} from './reservationTransitions.js';
import { lockActiveOwnStore } from './storeGuardService.js';
import { runInTransaction } from './transaction.js';

export const EXPIRATION_BATCH = 100;

const outOfStock = () =>
  new HttpError(409, 'OUT_OF_STOCK', 'No hay unidades disponibles de este libro en la librería');
const invalidTransition = () =>
  new HttpError(409, 'INVALID_TRANSITION', 'La reserva ya no admite esta acción');

async function sendNotice(notice, reservation, recipients, session) {
  await notify(
    recipients[notice.to],
    {
      type: notice.type,
      message: notice.message,
      link: notice.link,
      entityType: 'reservation',
      entityId: reservation._id,
    },
    session,
  );
}

/**
 * Solicitud del lector (FR-026 y FR-027): comprueba que hay una unidad disponible sin retenerla y
 * suma una reserva activa al lector de forma condicional.
 */
export async function createReservation({ userId, bookId, storeId, now = new Date() }, session) {
  const store = await Store.findOne({ _id: storeId, status: 'active' }).session(session);
  const offer =
    store &&
    // Una oferta nueva que espera la revisión de su precio no se puede reservar (T111)
    (await StoreBook.findOne({
      store_id: store._id,
      book_id: bookId,
      ...listedOfferFilter(),
    }).session(session));
  const book = offer && (await Book.findById(bookId, { title: 1 }).session(session));
  if (!book) throw notFound('Esta librería no ofrece el libro o no está disponible');
  if (availableOf(offer) < 1) throw outOfStock();

  const key = { user_id: userId, book_id: book._id, store_id: store._id };
  // Comprobación previa para dar un mensaje claro; el índice único parcial cubre las carreras
  if (await Reservation.exists({ ...key, is_active: true }).session(session)) {
    throw new HttpError(
      409,
      'DUPLICATE_RESERVATION',
      'Ya tienes una reserva activa de este libro en esta librería',
    );
  }
  const counted = await User.updateOne(
    { _id: userId, active_reservations: mongoose.trusted({ $lt: ENV.MAX_ACTIVE_RESERVATIONS }) },
    { $inc: { active_reservations: 1 } },
    { session },
  );
  if (counted.modifiedCount === 0) {
    throw new HttpError(
      409,
      'RESERVATION_LIMIT',
      `No puedes tener más de ${ENV.MAX_ACTIVE_RESERVATIONS} reservas activas`,
    );
  }
  const [reservation] = await Reservation.create(
    [
      {
        ...key,
        book_title: book.title,
        store_name: store.name,
        store_address: store.address,
        price_cents: offer.store_price_cents,
        expires_at: new Date(now.getTime() + ENV.PENDING_TTL_DAYS * DAY_MS),
      },
    ],
    { session },
  );
  await sendNotice(
    requestNotice(reservation),
    reservation,
    { store: store.owner_user_id },
    session,
  );
  return reservation;
}

/** Retiene, libera o descuenta la unidad en la oferta y recalcula los resúmenes del libro. */
async function applyStockEffects(from, to, reservation, session) {
  const { hold, release, consume } = effectsOf(from, to);
  if (!hold && !release && !consume) return;
  const offer = { store_id: reservation.store_id, book_id: reservation.book_id };
  const reserved = mongoose.trusted({ $gt: 0 });
  if (hold) {
    // Retener solo si queda alguna unidad libre (FR-029); si no, se revierte toda la transacción
    const held = await StoreBook.findOneAndUpdate(
      { ...offer, $expr: mongoose.trusted({ $lt: ['$reserved_count', '$stock'] }) },
      { $inc: { reserved_count: 1 } },
      { session },
    );
    if (!held) throw outOfStock();
  } else if (release) {
    await StoreBook.updateOne(
      { ...offer, reserved_count: reserved },
      { $inc: { reserved_count: -1 } },
      { session },
    );
  } else {
    await StoreBook.updateOne(
      { ...offer, reserved_count: reserved, stock: mongoose.trusted({ $gt: 0 }) },
      { $inc: { stock: -1, reserved_count: -1 } },
      { session },
    );
  }
  await refreshBookOffers(reservation.book_id, session);
}

/**
 * Aplica una acción a la reserva leída en la transacción. Devuelve la reserva actualizada, o null
 * si la acción no admite su estado o si otra operación la cambió antes (actualización condicional).
 */
async function applyTransition(current, action, context, session) {
  const name = resolveAction(action, current.status);
  if (!ACTIONS[name]?.from.includes(current.status)) return null;
  const store = await Store.findById(current.store_id, {
    status: 1,
    owner_user_id: 1,
    pickup_window_days: 1,
  })
    .session(session)
    .lean();
  if (name === 'accept' && store?.status !== 'active') {
    throw new HttpError(403, 'STORE_SUSPENDED', 'Tu librería está suspendida');
  }
  const pickupDays = store?.pickup_window_days ?? ENV.DEFAULT_PICKUP_DAYS;
  const updated = await Reservation.findOneAndUpdate(
    { _id: current._id, status: current.status },
    { $set: changesFor(name, { ...context, pickupDays }) },
    { new: true, runValidators: true, session },
  );
  if (!updated) return null;

  await applyStockEffects(current.status, updated.status, updated, session);
  if (effectsOf(current.status, updated.status).closes) {
    await User.updateOne(
      { _id: current.user_id, active_reservations: mongoose.trusted({ $gt: 0 }) },
      { $inc: { active_reservations: -1 } },
      { session },
    );
  }
  const recipients = { reader: current.user_id, store: store?.owner_user_id };
  for (const notice of noticesFor(name, updated, { note: context.note, pickupDays })) {
    await sendNotice(notice, updated, recipients, session);
  }
  // Se auditan las transiciones de la librería, del sistema y del administrador (FR-052)
  if (context.actorKind !== 'reader') {
    await record(
      {
        userId: context.actorId ?? null,
        action: 'status_change',
        entityType: 'reservation',
        entityId: updated._id,
        entityLabel: `${updated.book_title} · ${updated.store_name}`,
        before: current,
        after: updated,
      },
      session,
    );
  }
  return updated;
}

/**
 * Transición pedida por el lector o la librería. `storeId` o `userId` limitan la búsqueda a sus
 * reservas (404 si no es suya); con `requireActiveStore`, la tienda se bloquea en la transacción.
 */
export async function transition(reservationId, action, context, session) {
  const { storeId, ownerId, userId, requireActiveStore, now = new Date() } = context;
  if (requireActiveStore) await lockActiveOwnStore(storeId, ownerId, session);
  const scope = { _id: reservationId };
  if (storeId) scope.store_id = storeId;
  if (userId) scope.user_id = userId;
  const current = await Reservation.findOne(scope).session(session);
  if (!current) throw notFound('Reserva no encontrada');
  const updated = await applyTransition(current, action, { ...context, now }, session);
  if (!updated) throw invalidTransition();
  return updated;
}

/** Vence antes la reserva si ya pasó su plazo (V2-R8) y aplica la acción en su transacción. */
export async function runTransition(reservationId, action, context) {
  const scope = { _id: reservationId };
  if (context.storeId) scope.store_id = context.storeId;
  if (context.userId) scope.user_id = context.userId;
  await expireAllOverdue(scope);
  return runInTransaction((session) => transition(reservationId, action, context, session));
}

/** Vence un lote de reservas activas con el plazo cumplido. Devuelve {found, expired}. */
export async function expireOverdue(filter, session, now = new Date()) {
  const overdue = await Reservation.find({
    ...filter,
    is_active: true,
    expires_at: mongoose.trusted({ $lte: now }),
  })
    .sort({ expires_at: 1 })
    .limit(EXPIRATION_BATCH)
    .session(session);
  let expired = 0;
  for (const reservation of overdue) {
    const done = await applyTransition(
      reservation,
      'expire',
      { actorKind: 'system', now },
      session,
    );
    if (done) expired += 1;
  }
  return { found: overdue.length, expired };
}

/** Vence todas las reservas con el plazo cumplido, en lotes de 100, cada uno en su transacción. */
export async function expireAllOverdue(filter = {}, now = new Date()) {
  let total = 0;
  for (;;) {
    const { found, expired } = await runInTransaction((session) =>
      expireOverdue(filter, session, now),
    );
    total += expired;
    if (found < EXPIRATION_BATCH || expired === 0) return total;
  }
}

/**
 * Cierra las reservas activas que cumplen el filtro por una suspensión o una baja en cascada
 * (`store_suspended`, `book_removed` o `store_removed`). Devuelve cuántas se cerraron.
 */
export async function closeActiveFor(filter, reason, actorId, session) {
  const active = await Reservation.find({ ...filter, is_active: true }).session(session);
  const now = new Date();
  let closed = 0;
  for (const reservation of active) {
    const done = await applyTransition(
      reservation,
      reason,
      { actorKind: 'admin', actorId, now },
      session,
    );
    if (done) closed += 1;
  }
  return closed;
}

const idOf = (value) => String(value?._id ?? value);

/** Reservation del contrato; con withReader añade el nombre del lector (sin correo). */
export function toPublic(reservation, { withReader = false } = {}) {
  const json = {
    id: String(reservation._id),
    book: { id: idOf(reservation.book_id), title: reservation.book_title },
    store: {
      id: idOf(reservation.store_id),
      name: reservation.store_name,
      address: reservation.store_address,
    },
    price_cents: reservation.price_cents,
    status: reservation.status,
    created_at: reservation.created_at,
    accepted_at: reservation.accepted_at ?? null,
    pickup_deadline: reservation.pickup_deadline ?? null,
    expires_at: reservation.expires_at ?? null,
    closed_at: reservation.closed_at ?? null,
    close_reason: reservation.close_reason ?? null,
    close_note: reservation.close_note ?? null,
  };
  if (withReader) json.reader = { name: reservation.user_id?.name ?? null };
  return json;
}
