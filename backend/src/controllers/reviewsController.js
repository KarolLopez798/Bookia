// Reseñas de los lectores (FR-041 a FR-045, US6): listado público con historial, publicación y
// edición o borrado de las propias. Cada cambio recalcula la calificación del libro en la misma
// transacción (research V2-R10). Una reseña ajena o borrada responde 404, nunca 403.
import mongoose from 'mongoose';
import { Book } from '../models/Book.js';
import { RECOVERY_MS, Review } from '../models/Review.js';
import { currentReviewIds, recomputeBookRating } from '../services/ratingService.js';
import { runInTransaction } from '../services/transaction.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { recoverableUntil, toReview } from '../utils/reviewSerializers.js';

// Estados que su autor ve, edita y borra (FR-044); una borrada solo se puede recuperar (V3)
const OWN_STATUSES = ['visible', 'hidden'];
const LATEST_FIRST = { created_at: -1, _id: -1 };

async function assertBookExists(bookId, session) {
  if (!(await Book.exists({ _id: bookId }).session(session ?? null))) {
    throw notFound('Libro no encontrado');
  }
}

async function findOwnReview(req, session) {
  const review = await Review.findOne({
    _id: req.validated.params.id,
    user_id: req.user._id,
    status: mongoose.trusted({ $in: OWN_STATUSES }),
  }).session(session);
  if (!review) throw notFound('Reseña no encontrada');
  return review;
}

/** GET /books/:id/reviews: reseñas visibles, de la más reciente a la más antigua. */
export async function listBookReviews(req, res) {
  const { id } = req.validated.params;
  const { page, limit } = req.validated.query;
  await assertBookExists(id);
  const result = await paginate(
    Review,
    { book_id: id, status: 'visible' },
    { sort: LATEST_FIRST, page, limit },
  );
  const current = await currentReviewIds({
    bookIds: [id],
    userIds: [...new Set(result.items.map((review) => String(review.user_id)))],
  });
  res.json({
    ...result,
    items: result.items.map((review) =>
      toReview(review, { isCurrent: current.has(String(review._id)) }),
    ),
  });
}

/** POST /books/:id/reviews: la nueva reseña es siempre la vigente de su autor. */
export async function createReview(req, res) {
  const { id } = req.validated.params;
  const review = await runInTransaction(async (session) => {
    await assertBookExists(id, session);
    const [created] = await Review.create(
      [
        {
          ...req.validated.body,
          book_id: id,
          user_id: req.user._id,
          author_name: req.user.name,
        },
      ],
      { session },
    );
    await recomputeBookRating(id, session);
    return created;
  });
  res.status(201).json(toReview(review, { isCurrent: true }));
}

/**
 * GET /reviews/mine: las propias visibles, ocultas («en revisión») y borradas que todavía se pueden
 * recuperar, con su libro y estado.
 */
export async function listMyReviews(req, res) {
  const { page, limit } = req.validated.query;
  const recoverableSince = new Date(Date.now() - RECOVERY_MS);
  const result = await paginate(
    Review,
    {
      user_id: req.user._id,
      $or: [
        { status: mongoose.trusted({ $in: OWN_STATUSES }) },
        { status: 'deleted', deleted_at: mongoose.trusted({ $gt: recoverableSince }) },
      ],
    },
    { sort: LATEST_FIRST, populate: [{ path: 'book_id', select: 'title' }], page, limit },
  );
  const current = await currentReviewIds({
    bookIds: result.items.map((review) => String(review.book_id?._id ?? review.book_id)),
    userIds: [req.user._id],
  });
  res.json({
    ...result,
    items: result.items.map((review) =>
      toReview(review, { isCurrent: current.has(String(review._id)), withBook: true }),
    ),
  });
}

/** PATCH /reviews/:id: edita la calificación o el comentario sin cambiar su fecha (D11). */
export async function updateReview(req, res) {
  const review = await runInTransaction(async (session) => {
    const own = await findOwnReview(req, session);
    own.set({ ...req.validated.body, edited_at: new Date() });
    await own.save({ session });
    await recomputeBookRating(own.book_id, session);
    return own;
  });
  const current = await currentReviewIds({
    bookIds: [review.book_id],
    userIds: [review.user_id],
  });
  res.json(toReview(review, { isCurrent: current.has(String(review._id)) }));
}

/** DELETE /reviews/:id: la borra su autor, que puede recuperarla durante 30 días (FR-044, V3). */
export async function deleteReview(req, res) {
  await runInTransaction(async (session) => {
    const own = await findOwnReview(req, session);
    own.status = 'deleted';
    own.deleted_at = new Date();
    await own.save({ session });
    await recomputeBookRating(own.book_id, session);
  });
  res.status(204).end();
}

/** POST /reviews/:id/recover (V3, FR-028). Si estaba oculta por moderación, vuelve oculta. */
export async function recoverReview(req, res) {
  const review = await runInTransaction(async (session) => {
    const own = await Review.findOne({
      _id: req.validated.params.id,
      user_id: req.user._id,
    }).session(session);
    if (!own) throw notFound('Reseña no encontrada');
    if (own.status !== 'deleted') {
      throw new HttpError(409, 'NOT_DELETED', 'Solo se puede recuperar una reseña que borraste');
    }
    if (!recoverableUntil(own)) {
      throw new HttpError(409, 'RECOVERY_EXPIRED', 'Ya pasaron los 30 días para recuperarla');
    }
    own.set({ status: own.hidden_at ? 'hidden' : 'visible', deleted_at: null });
    await own.save({ session });
    await recomputeBookRating(own.book_id, session);
    return own;
  });
  const current = await currentReviewIds({ bookIds: [review.book_id], userIds: [review.user_id] });
  await review.populate('book_id', 'title');
  res.json(toReview(review, { isCurrent: current.has(String(review._id)), withBook: true }));
}
