// Formas de respuesta de las reseñas y sus reportes (contracts/rest-api.md § Reseñas y reportes)

import { RECOVERY_MS } from '../models/Review.js';

const idOf = (value) => String(value?._id ?? value);

/** Hasta cuándo puede su autor recuperar una reseña borrada, o null si no puede (V3, FR-028). */
export function recoverableUntil({ status, deleted_at: deletedAt, comment }) {
  if (status !== 'deleted' || !deletedAt || !comment) return null;
  const until = new Date(deletedAt.getTime() + RECOVERY_MS);
  return until > new Date() ? until : null;
}

/**
 * Review del contrato. `isCurrent` indica si cuenta para el promedio. Con `withBook` (las
 * reseñas propias) añade el estado y el libro, que debe venir poblado con su título.
 */
export function toReview(review, { isCurrent = false, withBook = false } = {}) {
  const json = {
    id: String(review._id),
    book_id: idOf(review.book_id),
    author: { id: idOf(review.user_id), name: review.author_name },
    rating: review.rating,
    comment: review.comment,
    created_at: review.created_at,
    edited_at: review.edited_at ?? null,
    is_current: Boolean(isCurrent),
  };
  if (withBook) {
    json.status = review.status;
    if (review.status === 'deleted') json.recoverable_until = recoverableUntil(review);
    json.book = { id: idOf(review.book_id), title: review.book_id?.title ?? null };
  }
  return json;
}

/** Reporte recién creado, tal como lo ve quien reporta. */
export function toReviewReport(report) {
  return {
    id: String(report._id),
    review_id: idOf(report.review_id),
    reason: report.reason,
    description: report.description ?? null,
    status: report.status,
    created_at: report.created_at,
  };
}

/** Poblado de GET /reviewReports: quién reporta y la reseña con el título de su libro. */
export const REPORT_POPULATE = [
  { path: 'reporter_id', select: 'name' },
  { path: 'review_id', populate: { path: 'book_id', select: 'title' } },
];

/**
 * Reporte tal como lo ve el administrador. Una reseña borrada por su autor no muestra su texto
 * a nadie (FR-044), ni siquiera aquí; queda su estado para decidir (research V2-R20).
 */
export function toAdminReport(report) {
  const review = report.review_id?._id ? report.review_id : null;
  return {
    id: String(report._id),
    reason: report.reason,
    description: report.description ?? null,
    status: report.status,
    resolution: report.resolution ?? null,
    resolution_note: report.resolution_note ?? null,
    resolved_at: report.resolved_at ?? null,
    reporter: report.reporter_id?._id ? { name: report.reporter_id.name } : null,
    created_at: report.created_at,
    review: review && {
      ...toReview(review, { withBook: true }),
      comment: review.status === 'deleted' ? null : review.comment,
    },
  };
}
