// Rutas de reseñas (contracts/rest-api.md § Reseñas y reportes):
// - /api/books/:id/reviews: listado público y publicación por un lector.
// - /api/reviews: las reseñas propias del lector y los reportes de reseñas ajenas.
// - /api/reviews/:id/moderation: decisión del administrador (M6; la cola está en /reviewReports)
import { Router } from 'express';
import { moderate } from '../controllers/moderationController.js';
import { createReport } from '../controllers/reviewReportsController.js';
import {
  createReview,
  deleteReview,
  listBookReviews,
  listMyReviews,
  recoverReview,
  updateReview,
} from '../controllers/reviewsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { requireVerifiedEmail } from '../middlewares/requireVerifiedEmail.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createReportSchema,
  createReviewSchema,
  listReviewsQuerySchema,
  moderationSchema,
  updateReviewSchema,
} from '../validators/reviewValidators.js';

const readerOnly = [authenticate, requireRole('user')];

// Se monta en /books/:id/reviews: mergeParams deja disponible el :id del libro
export const bookReviewsRoutes = Router({ mergeParams: true });

bookReviewsRoutes.get(
  '/',
  validate({ params: idParamSchema, query: listReviewsQuerySchema }),
  listBookReviews,
);
bookReviewsRoutes.post(
  '/',
  ...readerOnly,
  requireVerifiedEmail,
  validate({ params: idParamSchema, body: createReviewSchema }),
  createReview,
);

export const reviewsRoutes = Router();

reviewsRoutes.get(
  '/mine',
  ...readerOnly,
  validate({ query: listReviewsQuerySchema }),
  listMyReviews,
);
reviewsRoutes.patch(
  '/:id',
  ...readerOnly,
  validate({ params: idParamSchema, body: updateReviewSchema }),
  updateReview,
);
reviewsRoutes.delete('/:id', ...readerOnly, validate({ params: idParamSchema }), deleteReview);
reviewsRoutes.post(
  '/:id/recover',
  ...readerOnly,
  validate({ params: idParamSchema }),
  recoverReview,
);
reviewsRoutes.post(
  '/:id/reports',
  ...readerOnly,
  requireVerifiedEmail,
  validate({ params: idParamSchema, body: createReportSchema }),
  createReport,
);
reviewsRoutes.post(
  '/:id/moderation',
  authenticate,
  requireRole('admin'),
  validate({ params: idParamSchema, body: moderationSchema }),
  moderate,
);
