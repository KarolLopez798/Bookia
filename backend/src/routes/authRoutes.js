// Rutas de sesión: /api/auth
import { Router } from 'express';
import { login, logout, me } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authRateLimit } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { loginSchema } from '../validators/authValidators.js';

export const authRoutes = Router();

authRoutes.post('/login', authRateLimit, validate({ body: loginSchema }), login);
authRoutes.post('/logout', logout);
authRoutes.get('/me', authenticate, requireRole('user', 'store', 'admin'), me);
