// Vacía el texto de las reseñas que su autor borró hace más de 30 días (V3, FR-028). Las borradas
// antes de V3 no tienen fecha de borrado: nadie podía recuperarlas, así que se vacían ya
import mongoose from 'mongoose';
import { RECOVERY_MS, Review } from '../models/Review.js';
import { startIntervalJob } from './intervalJob.js';

const HOUR_MS = 60 * 60 * 1000;

/** Devuelve cuántas reseñas perdieron su texto. */
export async function purgeDeletedReviews(now = new Date()) {
  const expired = new Date(now.getTime() - RECOVERY_MS);
  const result = await Review.updateMany(
    {
      status: 'deleted',
      comment: mongoose.trusted({ $ne: null }),
      $or: [{ deleted_at: null }, { deleted_at: mongoose.trusted({ $lte: expired }) }],
    },
    { $set: { comment: null } },
  );
  return result.modifiedCount;
}

export function startReviewPurgeJob({ intervalMs = HOUR_MS } = {}) {
  return startIntervalJob({
    intervalMs,
    errorMessage: 'No se pudo vaciar el texto de las reseñas borradas:',
    run: () => purgeDeletedReviews(),
  });
}
