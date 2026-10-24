// Rutas de la revisión de precios altos: /api/priceReviews (solo admin, T111)
import { Router } from 'express';
import { approve, listPriceReviews, reject } from '../controllers/priceReviewsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  listPriceReviewsQuerySchema,
  rejectPriceReviewSchema,
} from '../validators/priceReviewValidators.js';

export const priceReviewsRoutes = Router();

priceReviewsRoutes.use(authenticate, requireRole('admin'));

priceReviewsRoutes.get('/', validate({ query: listPriceReviewsQuerySchema }), listPriceReviews);
priceReviewsRoutes.post('/:id/approve', validate({ params: idParamSchema }), approve);
priceReviewsRoutes.post(
  '/:id/reject',
  validate({ params: idParamSchema, body: rejectPriceReviewSchema }),
  reject,
);
