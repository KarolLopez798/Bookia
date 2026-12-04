// Gestión de usuarios: /api/admin/users (solo admin, V3)
import { Router } from 'express';
import {
  deactivate,
  getDeactivationImpact,
  grant,
  listUsers,
  reactivate,
  revoke,
} from '../controllers/adminUsersController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import { deactivateUserSchema, listUsersQuerySchema } from '../validators/userValidators.js';

export const adminUsersRoutes = Router();

adminUsersRoutes.use(authenticate, requireRole('admin'));

adminUsersRoutes.get('/', validate({ query: listUsersQuerySchema }), listUsers);
adminUsersRoutes.get(
  '/:id/deactivationImpact',
  validate({ params: idParamSchema }),
  getDeactivationImpact,
);
adminUsersRoutes.post(
  '/:id/deactivate',
  validate({ params: idParamSchema, body: deactivateUserSchema }),
  deactivate,
);
adminUsersRoutes.post('/:id/reactivate', validate({ params: idParamSchema }), reactivate);
adminUsersRoutes.post('/:id/grantAdmin', validate({ params: idParamSchema }), grant);
adminUsersRoutes.post('/:id/revokeAdmin', validate({ params: idParamSchema }), revoke);
