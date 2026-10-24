// Revisión de precios altos de las librerías (T111; decisiones del usuario del 2026-10-24).
// Un precio de más de $3,000.00 espera la decisión del administrador: una oferta nueva no se
// publica, una subida mantiene el precio anterior y un libro propuesto se publica sin precio de
// referencia. Todo se ejecuta dentro de la transacción de la operación, con auditoría y aviso
import { PRICE_REVIEW_THRESHOLD_CENTS } from '../models/limits.js';
import { Book } from '../models/Book.js';
import { PriceReview } from '../models/PriceReview.js';
import { Store } from '../models/Store.js';
import { StoreBook } from '../models/StoreBook.js';
import { formatCents } from '../utils/formatCents.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { notify } from './notificationService.js';
import { refreshBookOffers } from './offerStatsService.js';

// El aviso más largo (rechazo de un precio de referencia de $10,000.00 con un motivo de 200
// caracteres) ocupa 266 caracteres sin el título: así cabe entero en un aviso de 300
const MAX_TITLE_IN_MESSAGE = 34;
const shortTitle = (title) =>
  title.length <= MAX_TITLE_IN_MESSAGE ? title : `${title.slice(0, MAX_TITLE_IN_MESSAGE - 1)}…`;

/** Un precio necesita revisión si supera el umbral y no es una bajada del precio publicado. */
export const needsReview = (price, publishedPrice = null) =>
  price > PRICE_REVIEW_THRESHOLD_CENTS && (publishedPrice == null || price > publishedPrice);

const auditReview = (actorId, action, review, before, session) =>
  record(
    {
      userId: actorId,
      action,
      entityType: 'price_review',
      entityId: review._id,
      entityLabel: `${review.kind} ${String(review.book_id)} @ ${String(review.store_id)}`,
      before,
      after: review,
    },
    session,
  );

/** Crea la revisión pendiente o, si ya la había, la actualiza con el precio nuevo. */
export async function requestPriceReview(
  { kind, storeId, bookId, price, previousPrice = null, userId },
  session,
) {
  const key = { kind, store_id: storeId, book_id: bookId, status: 'pending' };
  const current = await PriceReview.findOne(key).session(session);
  if (current) {
    const before = current.toObject();
    current.set({ requested_price_cents: price, previous_price_cents: previousPrice });
    current.requested_by = userId;
    await current.save({ session });
    await auditReview(userId, 'update', current, before, session);
    return current;
  }
  const [created] = await PriceReview.create(
    [
      {
        ...key,
        requested_price_cents: price,
        previous_price_cents: previousPrice,
        requested_by: userId,
      },
    ],
    { session },
  );
  await auditReview(userId, 'create', created, null, session);
  return created;
}

/** Retira la revisión pendiente de una oferta (precio rebajado o la oferta se retira). */
export const cancelOfferReview = (storeId, bookId, session) =>
  PriceReview.deleteMany(
    { kind: 'offer', store_id: storeId, book_id: bookId, status: 'pending' },
    {
      session,
    },
  );

/**
 * Campos que hay que escribir en una oferta al fijarle un precio y la revisión que hace falta.
 * `current` es la oferta actual, o null en un alta.
 */
export function planOfferPrice(current, price) {
  const listed = current ? current.is_listed !== false : false;
  const published = listed ? current.store_price_cents : null;
  if (!needsReview(price, published)) {
    return { set: { store_price_cents: price, pending_price_cents: null, is_listed: true } };
  }
  // Una subida mantiene publicado el precio anterior; una oferta sin publicar guarda el pedido
  const set = listed
    ? { pending_price_cents: price }
    : { store_price_cents: price, pending_price_cents: price, is_listed: false };
  return { set, review: { previousPrice: published } };
}

/**
 * Marca la revisión como decidida. Dos decisiones simultáneas escriben el mismo documento: una
 * transacción aborta, se reintenta y ve la revisión ya decidida (409).
 */
async function decide(reviewId, changes, actorId, session) {
  const review = await PriceReview.findOne({ _id: reviewId }).session(session);
  if (!review) throw notFound('Revisión de precio no encontrada');
  if (review.status !== 'pending') {
    throw new HttpError(409, 'REVIEW_DECIDED', 'Esta revisión ya se decidió');
  }
  const before = review.toObject();
  review.set({ ...changes, decided_by: actorId, decided_at: new Date() });
  await review.save({ session });
  return { review, before };
}

async function loadTarget(review, session) {
  const [book, store] = await Promise.all([
    Book.findById(review.book_id).session(session),
    Store.findById(review.store_id, { name: 1, owner_user_id: 1 }).session(session),
  ]);
  const offer =
    review.kind === 'offer'
      ? await StoreBook.findOne({ store_id: review.store_id, book_id: review.book_id }).session(
          session,
        )
      : null;
  if (!book || !store || (review.kind === 'offer' && !offer)) {
    throw new HttpError(409, 'REVIEW_TARGET_GONE', 'La oferta o el libro ya no existen');
  }
  return { book, store, offer };
}

async function auditTarget(actorId, action, entityType, doc, before, label, session) {
  await record(
    {
      userId: actorId,
      action,
      entityType,
      entityId: doc._id,
      entityLabel: label,
      before,
      after: action === 'delete' ? null : doc,
    },
    session,
  );
}

const linkFor = (review) =>
  review.kind === 'offer' ? '/store/inventory' : `/books/${review.book_id}`;
const subjectOf = (review, book) =>
  `${review.kind === 'offer' ? 'el precio' : 'el precio de referencia'} de ${formatCents(
    review.requested_price_cents,
  )} para «${shortTitle(book.title)}»`;

/** Aprueba el precio: se publica en la oferta (o como precio de referencia del libro). */
export async function approvePriceReview(reviewId, actorId, session) {
  const { review, before } = await decide(reviewId, { status: 'approved' }, actorId, session);
  const { book, store, offer } = await loadTarget(review, session);
  if (offer) {
    const offerBefore = offer.toObject();
    offer.set({
      store_price_cents: review.requested_price_cents,
      pending_price_cents: null,
      is_listed: true,
    });
    await offer.save({ session });
    await refreshBookOffers(book._id, session);
    await auditTarget(
      actorId,
      'update',
      'store_book',
      offer,
      offerBefore,
      `${book.title} @ ${store.name}`,
      session,
    );
  } else {
    const bookBefore = book.toObject();
    book.price_cents = review.requested_price_cents;
    await book.save({ session });
    await auditTarget(actorId, 'update', 'book', book, bookBefore, book.title, session);
  }
  await auditReview(actorId, 'approve', review, before, session);
  await notify(
    store.owner_user_id,
    {
      type: 'price_review_approved',
      message: `Se aprobó ${subjectOf(review, book)}.`,
      link: linkFor(review),
      entityType: 'price_review',
      entityId: review._id,
    },
    session,
  );
  return review;
}

/**
 * Rechaza el precio con un motivo que recibe la librería. Una oferta nueva se retira (nunca fue
 * pública); una subida conserva el precio anterior; un libro propuesto sigue sin precio.
 */
export async function rejectPriceReview(reviewId, reason, actorId, session) {
  const { review, before } = await decide(
    reviewId,
    { status: 'rejected', rejection_reason: reason },
    actorId,
    session,
  );
  const { book, store, offer } = await loadTarget(review, session);
  const label = `${book.title} @ ${store.name}`;
  if (offer && offer.is_listed === false) {
    await offer.deleteOne({ session });
    await auditTarget(actorId, 'delete', 'store_book', offer, offer, label, session);
  } else if (offer) {
    const offerBefore = offer.toObject();
    offer.pending_price_cents = null;
    await offer.save({ session });
    await auditTarget(actorId, 'update', 'store_book', offer, offerBefore, label, session);
  }
  await auditReview(actorId, 'reject', review, before, session);
  await notify(
    store.owner_user_id,
    {
      type: 'price_review_rejected',
      message: `Se rechazó ${subjectOf(review, book)}. Motivo: ${reason}`,
      link: linkFor(review),
      entityType: 'price_review',
      entityId: review._id,
    },
    session,
  );
  return review;
}
