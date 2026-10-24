// Cola de reportes de reseñas del administrador: /api/reviewReports (M6, solo admin)
import { Router } from 'express';
import { dismiss } from '../controllers/moderationController.js';
import { listReports } from '../controllers/reviewReportsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import { dismissReportSchema, listReportsQuerySchema } from '../validators/reviewValidators.js';

export const reviewReportsRoutes = Router();

reviewReportsRoutes.use(authenticate, requireRole('admin'));

reviewReportsRoutes.get('/', validate({ query: listReportsQuerySchema }), listReports);
reviewReportsRoutes.post(
  '/:id/dismiss',
  validate({ params: idParamSchema, body: dismissReportSchema }),
  dismiss,
);
