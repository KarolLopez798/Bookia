// Calificación de cada libro con la última reseña visible de cada lector (FR-042, FR-045,
// research V2-R10). Solo cuentan las reseñas `visible`: ocultar, volver a mostrar o eliminar una
// reseña (moderación, M6) solo cambia su estado o la borra y vuelve a llamar a
// recomputeBookRating dentro de la misma transacción.
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { Review } from '../models/Review.js';

const toObjectId = (id) => new mongoose.Types.ObjectId(String(id));

// La más reciente por fecha de publicación (D11); con la misma fecha, la creada después (_id)
const LATEST_FIRST = { created_at: -1, _id: -1 };

/** Agregación de V2-R10: última reseña visible de cada lector → promedio y recuentos. */
export function ratingPipeline(bookId) {
  return [
    { $match: { book_id: toObjectId(bookId), status: 'visible' } },
    { $sort: { user_id: 1, ...LATEST_FIRST } },
    { $group: { _id: '$user_id', rating: { $first: '$rating' }, reviews: { $sum: 1 } } },
    {
      $group: {
        _id: null,
        rating_avg: { $avg: '$rating' },
        rating_users: { $sum: 1 },
        reviews_count: { $sum: '$reviews' },
      },
    },
  ];
}

/** Resúmenes de Book a partir del resultado de la agregación (sin reseñas: promedio null). */
export function toRatingSummary(stats) {
  if (!stats?.rating_users) return { rating_avg: null, rating_users: 0, reviews_count: 0 };
  return {
    rating_avg: stats.rating_avg,
    rating_users: stats.rating_users,
    reviews_count: stats.reviews_count,
  };
}

/** Recalcula rating_avg, rating_users y reviews_count de un libro y los guarda. */
export async function recomputeBookRating(bookId, session) {
  const [stats] = await Review.aggregate(ratingPipeline(bookId)).session(session ?? null);
  const summary = toRatingSummary(stats);
  await Book.updateOne({ _id: bookId }, { $set: summary }, { session });
  return summary;
}

/**
 * Ids de las reseñas vigentes (las que cuentan para el promedio) entre los libros y lectores
 * indicados: la última reseña visible de cada par libro-lector. Una sola consulta por página.
 */
export async function currentReviewIds({ bookIds, userIds }, session) {
  if (bookIds.length === 0 || userIds.length === 0) return new Set();
  const rows = await Review.aggregate([
    {
      $match: {
        book_id: { $in: bookIds.map(toObjectId) },
        user_id: { $in: userIds.map(toObjectId) },
        status: 'visible',
      },
    },
    { $sort: LATEST_FIRST },
    { $group: { _id: { book: '$book_id', user: '$user_id' }, current: { $first: '$_id' } } },
  ]).session(session ?? null);
  return new Set(rows.map((row) => String(row.current)));
}
