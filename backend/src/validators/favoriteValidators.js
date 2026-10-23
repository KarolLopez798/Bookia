// Validación de los favoritos del lector (contracts/rest-api.md § Favoritos)
import { z } from 'zod';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const favoriteParamsSchema = z.strictObject({ bookId: objectIdSchema });

export const listFavoritesQuerySchema = paginationQuerySchema;
