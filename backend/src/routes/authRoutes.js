// Rutas de sesión: /api/auth
import { Router } from 'express';
import { login, logout, me, register } from '../controllers/authController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { authRateLimit } from '../middlewares/rateLimit.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { loginSchema, registerSchema } from '../validators/authValidators.js';

export const authRoutes = Router();

authRoutes.post('/register', authRateLimit, validate({ body: registerSchema }), register);
authRoutes.post('/login', authRateLimit, validate({ body: loginSchema }), login);
authRoutes.post('/logout', logout);
authRoutes.get('/me', authenticate, requireRole('user', 'store', 'admin'), me);
