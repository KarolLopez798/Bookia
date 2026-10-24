// Moderación de reseñas por el administrador (FR-048 a FR-050, US7). Cada decisión recalcula la
// calificación del libro, resuelve los reportes y se audita en la misma transacción
import { Book } from '../models/Book.js';
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { record } from './auditService.js';
import { recomputeBookRating } from './ratingService.js';

// Estado desde el que se permite cada acción; eliminar vale para cualquiera, también para una
// reseña ya borrada por su autor que conserva reportes pendientes (research V2-R20)
const ACTIONS = {
  hide: {
    from: ['visible'],
    resolution: 'hidden',
    auditAction: 'hide',
    invalid: 'Solo se puede ocultar una reseña visible',
  },
  unhide: {
    from: ['hidden'],
    resolution: 'unhidden',
    auditAction: 'unhide',
    invalid: 'Solo se puede volver a mostrar una reseña oculta',
  },
  delete: {
    from: ['visible', 'hidden', 'deleted'],
    resolution: 'deleted',
    auditAction: 'delete_permanent',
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

/**
 * Oculta, vuelve a mostrar o elimina una reseña. Devuelve la reseña modificada, o null si se
 * eliminó: entonces desaparecen también sus reportes (data-model.md § Review).
 */
export async function moderateReview(reviewId, action, note, actorId, session) {
  const rule = ACTIONS[action];
  const review = await Review.findById(reviewId).session(session);
  if (!review) throw notFound('Reseña no encontrada');
  if (!rule.from.includes(review.status)) {
    throw new HttpError(409, 'INVALID_TRANSITION', rule.invalid);
  }
  const before = review.toObject();
  const entityLabel = `Moderación de la ${await reviewLabel(review, session)}`;

  let after = null;
  if (action === 'delete') {
    await ReviewReport.deleteMany({ review_id: review._id }, { session });
    await review.deleteOne({ session });
  } else {
    const hidden = action === 'hide';
    review.set({
      status: hidden ? 'hidden' : 'visible',
      hidden_at: hidden ? new Date() : null,
      hidden_by: hidden ? actorId : null,
    });
    await review.save({ session });
    await ReviewReport.updateMany(
      { review_id: review._id, status: 'pending' },
      { $set: resolutionOf(rule.resolution, actorId, note) },
      { session },
    );
    after = review;
  }
  await recomputeBookRating(review.book_id, session);
  // La nota del administrador queda en el registro; en delete_permanent sin el comentario (FR-050)
  const noteSnapshot = note ? { moderation_note: note } : {};
  await record(
    {
      userId: actorId,
      action: rule.auditAction,
      entityType: 'review',
      entityId: review._id,
      entityLabel,
      before,
      after: after ? { ...after.toObject(), ...noteSnapshot } : note ? noteSnapshot : null,
    },
    session,
  );
  return after;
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
