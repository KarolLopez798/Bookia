// Decisiones de moderación del administrador (FR-048 a FR-050, US7 escenarios 3 a 6)
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { dismissReport, moderateReview } from '../services/moderationService.js';
import { runInTransaction } from '../services/transaction.js';
import { REPORT_POPULATE, toAdminReport, toReview } from '../utils/reviewSerializers.js';

/** POST /reviews/:id/moderation: 200 con la reseña, o 204 si se eliminó. */
export async function moderate(req, res) {
  const { action, note } = req.validated.body;
  const review = await runInTransaction((session) =>
    moderateReview(req.validated.params.id, action, note, req.user._id, session),
  );
  if (!review) return res.status(204).end();
  const populated = await Review.findById(review._id).populate('book_id', 'title').lean();
  return res.json(toReview(populated, { withBook: true }));
}

/** POST /reviewReports/:id/dismiss */
export async function dismiss(req, res) {
  const report = await runInTransaction((session) =>
    dismissReport(req.validated.params.id, req.validated.body.note, req.user._id, session),
  );
  const populated = await ReviewReport.findById(report._id).populate(REPORT_POPULATE).lean();
  res.json(toAdminReport(populated));
}
