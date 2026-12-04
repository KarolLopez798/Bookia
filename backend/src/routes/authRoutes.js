// Rutas de sesión: /api/auth
import { Router } from 'express';
import { login, logout, me, register } from '../controllers/authController.js';
import { verifyEmail } from '../controllers/emailVerificationController.js';
import { checkReset, requestReset, resetPassword } from '../controllers/passwordResetController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authRateLimit } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import {
  requestResetSchema,
  resetPasswordSchema,
  tokenParamSchema,
} from '../validators/accountValidators.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

export const authRoutes = Router();

authRoutes.post('/register', authRateLimit, validate({ body: registerSchema }), register);
authRoutes.post('/login', authRateLimit, validate({ body: loginSchema }), login);
authRoutes.post('/logout', logout);
authRoutes.get('/me', authenticate, requireRole('user', 'store', 'admin'), me);

// V3: recuperación de la contraseña y verificación del correo
authRoutes.post(
  '/passwordReset',
  authRateLimit,
  validate({ body: requestResetSchema }),
  requestReset,
);
authRoutes.get(
  '/passwordReset/:token',
  authRateLimit,
  validate({ params: tokenParamSchema }),
  checkReset,
);
authRoutes.post(
  '/passwordReset/:token',
  authRateLimit,
  validate({ params: tokenParamSchema, body: resetPasswordSchema }),
  resetPassword,
);
authRoutes.post(
  '/emailVerification/:token',
  authRateLimit,
  validate({ params: tokenParamSchema }),
  verifyEmail,
);
