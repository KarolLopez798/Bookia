// Rutas de solicitudes de librería: /api/storeApplications
import { Router } from 'express';
import {
  approve,
  createApplication,
  listApplications,
  listMyApplications,
  reject,
} from '../controllers/storeApplicationsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { requireVerifiedEmail } from '../middlewares/requireVerifiedEmail.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createApplicationSchema,
  listApplicationsQuerySchema,
  rejectApplicationSchema,
} from '../validators/storeApplicationValidators.js';

export const storeApplicationsRoutes = Router();
const adminOnly = [authenticate, requireRole('admin')];

storeApplicationsRoutes.post(
  '/',
  authenticate,
  requireRole('user'),
  requireVerifiedEmail,
  validate({ body: createApplicationSchema }),
  createApplication,
);
// La librería aprobada sigue viendo el historial de sus solicitudes
storeApplicationsRoutes.get(
  '/mine',
  authenticate,
  requireRole('user', 'store'),
  listMyApplications,
);
storeApplicationsRoutes.get(
  '/',
  ...adminOnly,
  validate({ query: listApplicationsQuerySchema }),
  listApplications,
);
storeApplicationsRoutes.post(
  '/:id/approve',
  ...adminOnly,
  validate({ params: idParamSchema }),
  approve,
);
storeApplicationsRoutes.post(
  '/:id/reject',
  ...adminOnly,
  validate({ params: idParamSchema, body: rejectApplicationSchema }),
  reject,
);
