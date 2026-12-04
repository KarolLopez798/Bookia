// Moderación de reseñas por el administrador (FR-048 a FR-050, US7; restaurar, V3 FR-026 y FR-027).
// Cada decisión recalcula la calificación del libro, resuelve los reportes y se audita en la misma
// transacción
import { Book } from '../models/Book.js';
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { recomputeBookRating } from './ratingService.js';

const NOT_HIDDEN = { hidden_at: null, hidden_by: null };

// Estado desde el que se permite cada acción, y lo que cambia. Eliminar conserva el texto para
// poder restaurar la reseña; si ya la había borrado su autor, desaparece (research V2-R20)
const ACTIONS = {
  hide: {
    from: ['visible'],
    changes: (actorId) => ({ status: 'hidden', hidden_at: new Date(), hidden_by: actorId }),
    resolution: 'hidden',
    auditAction: 'hide',
    invalid: 'Solo se puede ocultar una reseña visible',
  },
  unhide: {
    from: ['hidden'],
    changes: () => ({ status: 'visible', ...NOT_HIDDEN }),
    resolution: 'unhidden',
    auditAction: 'unhide',
    invalid: 'Solo se puede volver a mostrar una reseña oculta',
  },
  delete: {
    from: ['visible', 'hidden', 'deleted'],
    changes: (actorId) => ({ status: 'removed', removed_at: new Date(), removed_by: actorId }),
    resolution: 'deleted',
    auditAction: 'delete_permanent',
    invalid: 'La reseña ya está eliminada',
  },
};

/** «reseña de Ana sobre «Aura»»: etiqueta de las entradas de auditoría. */
async function reviewLabel(review, session) {
  const book = await Book.findById(review.book_id, { title: 1 }).session(session).lean();
  return `reseña de ${review.author_name} sobre «${book?.title ?? 'libro retirado'}»`;
}

const resolutionOf = (resolution, actorId, note) => ({
  status: 'resolved',
  resolution,
  resolved_by: actorId,
  resolved_at: new Date(),
  resolution_note: note ?? null,
});

const auditReview = async (review, { action, before, after, actorId }, session) =>
  record(
    {
      userId: actorId,
      action,
      entityType: 'review',
      entityId: review._id,
      entityLabel: `Moderación de la ${await reviewLabel(review, session)}`,
      before,
      after,
    },
    session,
  );

/** Oculta, vuelve a mostrar o elimina una reseña. Devuelve la reseña, o null si ya no existe. */
export async function moderateReview(reviewId, action, note, actorId, session) {
  const rule = ACTIONS[action];
  const review = await Review.findById(reviewId).session(session);
  if (!review) throw notFound('Reseña no encontrada');
  if (!rule.from.includes(review.status)) {
    throw new HttpError(409, 'INVALID_TRANSITION', rule.invalid);
  }
  const before = review.toObject();

  let after = null;
  if (review.status === 'deleted') {
    // Su autor la borró: nadie puede restaurarla por él, y así tampoco la recupera
    await ReviewReport.deleteMany({ review_id: review._id }, { session });
    await review.deleteOne({ session });
  } else {
    review.set(rule.changes(actorId));
    await review.save({ session });
    await ReviewReport.updateMany(
      { review_id: review._id, status: 'pending' },
      { $set: resolutionOf(rule.resolution, actorId, note) },
      { session },
    );
    after = review;
  }
  await recomputeBookRating(review.book_id, session);
  // La nota del administrador queda en el registro
  const noteSnapshot = note ? { moderation_note: note } : {};
  await auditReview(
    review,
    {
      action: rule.auditAction,
      before,
      after: after ? { ...after.toObject(), ...noteSnapshot } : note ? noteSnapshot : null,
      actorId,
    },
    session,
  );
  return after;
}

/** Restaura una reseña eliminada por la moderación: vuelve a verse y a contar (V3, FR-027). */
export async function restoreReview(reviewId, actorId, session) {
  const review = await Review.findById(reviewId).session(session);
  if (!review) throw notFound('La reseña ya no existe. Puede que se retirara su libro');
  if (review.status !== 'removed') {
    throw new HttpError(
      409,
      'NOT_REMOVED',
      'Solo se puede restaurar una reseña eliminada por la moderación',
    );
  }
  const before = review.toObject();
  review.set({ status: 'visible', removed_at: null, removed_by: null, ...NOT_HIDDEN });
  await review.save({ session });
  await recomputeBookRating(review.book_id, session);
  await auditReview(review, { action: 'restore', before, after: review, actorId }, session);
  return review;
}

/** Descarta un reporte pendiente: la reseña no cambia (US7 escenario 6). */
export async function dismissReport(reportId, note, actorId, session) {
  const report = await ReviewReport.findById(reportId).session(session);
  if (!report) throw notFound('Reporte no encontrado');
  if (report.status !== 'pending') {
    throw new HttpError(409, 'REPORT_RESOLVED', 'Este reporte ya está resuelto');
  }
  const before = report.toObject();
  report.set(resolutionOf('dismissed', actorId, note));
  await report.save({ session });
  const review = await Review.findById(report.review_id, { author_name: 1, book_id: 1 })
    .session(session)
    .lean();
  await record(
    {
      userId: actorId,
      action: 'dismiss',
      entityType: 'review_report',
      entityId: report._id,
      entityLabel: review ? `Reporte de la ${await reviewLabel(review, session)}` : 'Reporte',
      before,
      after: report,
    },
    session,
  );
  return report;
}
