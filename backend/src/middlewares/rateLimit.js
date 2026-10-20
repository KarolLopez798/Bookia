// Límite de peticiones por IP en /api/auth/* como defensa adicional (research R4)
import { rateLimit } from 'express-rate-limit';
import { ENV } from '../config/env.js';

export const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: ENV.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    res.status(429).json({
      error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiados intentos. Prueba más tarde' },
    });
  },
});
