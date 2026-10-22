// Rutas del perfil propio: /api/me (cualquier cuenta con sesión; sin id en la ruta)
import { Router } from 'express';
import { changePassword, updateProfile } from '../controllers/profileController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authRateLimit } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { changePasswordSchema, updateProfileSchema } from '../validators/profileValidators.js';

export const profileRoutes = Router();
const anyAccount = [authenticate, requireRole('user', 'store', 'admin')];

profileRoutes.patch('/', ...anyAccount, validate({ body: updateProfileSchema }), updateProfile);
profileRoutes.post(
  '/password',
  authRateLimit,
  ...anyAccount,
  validate({ body: changePasswordSchema }),
  changePassword,
);
