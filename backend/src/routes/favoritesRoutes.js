// Rutas de favoritos: /api/favorites (solo lectores; siempre sobre su propia cuenta)
import { Router } from 'express';
import { deleteFavorite, listFavorites, putFavorite } from '../controllers/favoritesController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import {
  favoriteParamsSchema,
  listFavoritesQuerySchema,
} from '../validators/favoriteValidators.js';

export const favoritesRoutes = Router();
const readerOnly = [authenticate, requireRole('user')];

favoritesRoutes.get(
  '/',
  ...readerOnly,
  validate({ query: listFavoritesQuerySchema }),
  listFavorites,
);
favoritesRoutes.put(
  '/:bookId',
  ...readerOnly,
  validate({ params: favoriteParamsSchema }),
  putFavorite,
);
favoritesRoutes.delete(
  '/:bookId',
  ...readerOnly,
  validate({ params: favoriteParamsSchema }),
  deleteFavorite,
);
