// Paneles del administrador: /api/admin (solo admin). La sección Populares del panel usa
// GET /rankings/popular, que ya incluye favorites_count
import { Router } from 'express';
import { reviewStats } from '../controllers/adminReviewStatsController.js';
import { listRemovedReviews, restore } from '../controllers/moderationController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { reviewStatsQuerySchema } from '../validators/adminValidators.js';
import { idParamSchema } from '../validators/common.js';
import { listReviewsQuerySchema } from '../validators/reviewValidators.js';

export const adminRoutes = Router();

adminRoutes.use(authenticate, requireRole('admin'));

adminRoutes.get('/reviewStats', validate({ query: reviewStatsQuerySchema }), reviewStats);
// V3: reseñas eliminadas por la moderación
adminRoutes.get(
  '/reviews/removed',
  validate({ query: listReviewsQuerySchema }),
  listRemovedReviews,
);
adminRoutes.post('/reviews/:id/restore', validate({ params: idParamSchema }), restore);
