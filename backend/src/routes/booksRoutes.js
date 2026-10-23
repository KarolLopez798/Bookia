// Rutas de libros: /api/books (lectura pública, escritura solo admin)
import { Router } from 'express';
import {
  createBook,
  deleteBook,
  getBookDeletionImpact,
  getDuplicates,
  updateBook,
} from '../controllers/adminBooksController.js';
import { getBook, listBooks } from '../controllers/booksController.js';
import { authenticate, optionalAuthenticate } from '../middlewares/authenticate.js';
import { forStoreRole, loadOwnStore } from '../middlewares/loadOwnStore.js';
import { requireActiveStore } from '../middlewares/requireActiveStore.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import {
  createBookSchema,
  duplicatesQuerySchema,
  listBooksQuerySchema,
  updateBookSchema,
} from '../validators/bookValidators.js';
import { idParamSchema } from '../validators/common.js';

export const booksRoutes = Router();
const adminOnly = [authenticate, requireRole('admin')];
// Las librerías consultan duplicados y, si están activas, añaden títulos al catálogo (FR-017);
// la ficha global solo la edita el administrador
const storeOrAdmin = [authenticate, requireRole('store', 'admin'), forStoreRole(loadOwnStore)];
const activeStoreOrAdmin = [...storeOrAdmin, forStoreRole(requireActiveStore)];

// Lectura pública; con sesión de lector, cada libro indica si es favorito (is_favorite)
booksRoutes.get('/', optionalAuthenticate, validate({ query: listBooksQuerySchema }), listBooks);
// Antes de /:id para que "duplicates" no se interprete como un id
booksRoutes.get(
  '/duplicates',
  ...storeOrAdmin,
  validate({ query: duplicatesQuerySchema }),
  getDuplicates,
);
booksRoutes.get('/:id', optionalAuthenticate, validate({ params: idParamSchema }), getBook);
booksRoutes.post('/', ...activeStoreOrAdmin, validate({ body: createBookSchema }), createBook);
booksRoutes.patch(
  '/:id',
  ...adminOnly,
  validate({ params: idParamSchema, body: updateBookSchema }),
  updateBook,
);
booksRoutes.get(
  '/:id/deletionImpact',
  ...adminOnly,
  validate({ params: idParamSchema }),
  getBookDeletionImpact,
);
booksRoutes.delete('/:id', ...adminOnly, validate({ params: idParamSchema }), deleteBook);
