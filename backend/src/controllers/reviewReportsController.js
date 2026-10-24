// Reportes de reseñas (FR-047, US7 escenarios 1 y 2): un lector reporta una reseña visible ajena,
// una sola vez. El administrador consulta la cola (M6); sus decisiones están en
// moderationController
import { Review } from '../models/Review.js';
import { ReviewReport } from '../models/ReviewReport.js';
import { HttpError, notFound } from '../utils/httpError.js';
import { paginate } from '../utils/pagination.js';
import { REPORT_POPULATE, toAdminReport, toReviewReport } from '../utils/reviewSerializers.js';

const alreadyReported = () => new HttpError(409, 'ALREADY_REPORTED', 'Ya reportaste esta reseña');

/** POST /reviews/:id/reports */
export async function createReport(req, res) {
  // Solo se reportan las reseñas que el público puede ver
  const review = await Review.findOne(
    { _id: req.validated.params.id, status: 'visible' },
    { user_id: 1 },
  ).lean();
  if (!review) throw notFound('Reseña no encontrada');
  if (String(review.user_id) === String(req.user._id)) {
    throw new HttpError(400, 'OWN_REVIEW', 'No puedes reportar tu propia reseña');
  }
  // Comprobación previa para el caso habitual; el índice único cubre las peticiones simultáneas
  if (await ReviewReport.exists({ review_id: review._id, reporter_id: req.user._id })) {
    throw alreadyReported();
  }
  let report;
  try {
    report = await ReviewReport.create({
      ...req.validated.body,
      review_id: review._id,
      reporter_id: req.user._id,
    });
  } catch (error) {
    if (error?.code === 11000) throw alreadyReported();
    throw error;
  }
  res.status(201).json(toReviewReport(report));
}

/** GET /reviewReports: los pendientes, del más antiguo al más reciente (es una cola). */
export async function listReports(req, res) {
  const { status, page, limit } = req.validated.query;
  const direction = status === 'pending' ? 1 : -1;
  const result = await paginate(
    ReviewReport,
    { status },
    { sort: { created_at: direction, _id: direction }, populate: REPORT_POPULATE, page, limit },
  );
  res.json({ ...result, items: result.items.map(toAdminReport) });
}
