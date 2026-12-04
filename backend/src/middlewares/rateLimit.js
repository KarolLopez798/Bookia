// Límite de peticiones por IP en /api/auth/* como defensa adicional (research R4)
import { rateLimit } from 'express-rate-limit';
import { ENV } from '../config/env.js';

const WINDOW_MS = 15 * 60 * 1000;
// Subidas de portadas por IP en cada ventana (V3): de sobra para catalogar a mano
const MAX_UPLOADS = 100;

export const uploadRateLimit = rateLimit({
  windowMs: WINDOW_MS,
  limit: MAX_UPLOADS,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    res.status(429).json({
      error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiadas imágenes. Prueba más tarde' },
    });
  },
});

export const authRateLimit = rateLimit({
  windowMs: WINDOW_MS,
  limit: ENV.AUTH_RATE_LIMIT_MAX,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler(_req, res) {
    res.status(429).json({
      error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiados intentos. Prueba más tarde' },
    });
  },
});
