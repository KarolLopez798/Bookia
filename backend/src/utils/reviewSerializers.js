// Formas de respuesta de las reseñas y sus reportes (contracts/rest-api.md § Reseñas y reportes)

const idOf = (value) => String(value?._id ?? value);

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
