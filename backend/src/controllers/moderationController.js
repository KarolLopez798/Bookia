// Decisiones de moderación del administrador (FR-048 a FR-050, US7 escenarios 3 a 6; V3, N7)
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { dismissReport, moderateReview, restoreReview } from '../services/moderationService.js';
import { runInTransaction } from '../services/transaction.js';
import { paginate } from '../utils/pagination.js';
import { REPORT_POPULATE, toAdminReport, toReview } from '../utils/reviewSerializers.js';

async function sendReview(res, id) {
  const populated = await Review.findById(id).populate('book_id', 'title').lean();
  res.json(toReview(populated, { withBook: true }));
}

/** POST /reviews/:id/moderation: 200 con la reseña, o 204 si se eliminó. */
export async function moderate(req, res) {
  const { action, note } = req.validated.body;
  const review = await runInTransaction((session) =>
    moderateReview(req.validated.params.id, action, note, req.user._id, session),
  );
  if (action === 'delete') return res.status(204).end();
  return sendReview(res, review._id);
}

/** GET /admin/reviews/removed: las eliminadas por la moderación, la más reciente primero (V3). */
export async function listRemovedReviews(req, res) {
  const { page, limit } = req.validated.query;
  const result = await paginate(
    Review,
    { status: 'removed' },
    {
      sort: { removed_at: -1, _id: -1 },
      populate: [{ path: 'book_id', select: 'title' }],
      page,
      limit,
    },
  );
  res.json({
    ...result,
    items: result.items.map((review) => ({
      ...toReview(review, { withBook: true }),
      removed_at: review.removed_at,
    })),
  });
}

/** POST /admin/reviews/:id/restore (V3) */
export async function restore(req, res) {
  const review = await runInTransaction((session) =>
    restoreReview(req.validated.params.id, req.user._id, session),
  );
  await sendReview(res, review._id);
}

/** POST /reviewReports/:id/dismiss */
export async function dismiss(req, res) {
  const report = await runInTransaction((session) =>
    dismissReport(req.validated.params.id, req.validated.body.note, req.user._id, session),
  );
  const populated = await ReviewReport.findById(report._id).populate(REPORT_POPULATE).lean();
  res.json(toAdminReport(populated));
}
