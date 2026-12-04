// Rutas del perfil propio: /api/me (cualquier cuenta con sesión; sin id en la ruta)
import { Router } from 'express';
import { resendVerification } from '../controllers/emailVerificationController.js';
import {
  getSettings,
  removeSubscription,
  subscribe,
  unsubscribe,
  updateSettings,
} from '../controllers/notificationSettingsController.js';
import { changePassword, updateProfile } from '../controllers/profileController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authRateLimit } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  notificationSettingsSchema,
  pushSubscriptionSchema,
} from '../validators/notificationValidators.js';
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

// V3: reenviar el correo de verificación
profileRoutes.post('/emailVerification', authRateLimit, ...anyAccount, resendVerification);

// V3: canales de aviso
profileRoutes.get('/notificationSettings', ...anyAccount, getSettings);
profileRoutes.patch(
  '/notificationSettings',
  ...anyAccount,
  validate({ body: notificationSettingsSchema }),
  updateSettings,
);
profileRoutes.post(
  '/pushSubscriptions',
  ...anyAccount,
  validate({ body: pushSubscriptionSchema }),
  subscribe,
);
profileRoutes.post(
  '/pushSubscriptions/unsubscribe',
  ...anyAccount,
  validate({ body: pushSubscriptionSchema }),
  unsubscribe,
);
profileRoutes.delete(
  '/pushSubscriptions/:id',
  ...anyAccount,
  validate({ params: idParamSchema }),
  removeSubscription,
);
