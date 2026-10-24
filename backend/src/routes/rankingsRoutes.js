// Rutas de los rankings: /api/rankings (públicas; con sesión de lector marcan is_favorite)
import { Router } from 'express';
import { popular, topRated } from '../controllers/rankingsController.js';
import { optionalAuthenticate } from '../middlewares/authenticate.js';
import { validate } from '../middlewares/validate.js';
import { paginationQuerySchema } from '../validators/common.js';

export const rankingsRoutes = Router();

rankingsRoutes.use(optionalAuthenticate);
rankingsRoutes.get('/popular', validate({ query: paginationQuerySchema }), popular);
rankingsRoutes.get('/topRated', validate({ query: paginationQuerySchema }), topRated);
