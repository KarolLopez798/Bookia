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
import { authenticate } from '../middlewares/authenticate.js';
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
// M3 abre POST / y GET /duplicates a las librerías activas
const adminOnly = [authenticate, requireRole('admin')];

booksRoutes.get('/', validate({ query: listBooksQuerySchema }), listBooks);
// Antes de /:id para que "duplicates" no se interprete como un id
booksRoutes.get(
  '/duplicates',
  ...adminOnly,
  validate({ query: duplicatesQuerySchema }),
  getDuplicates,
);
booksRoutes.get('/:id', validate({ params: idParamSchema }), getBook);
booksRoutes.post('/', ...adminOnly, validate({ body: createBookSchema }), createBook);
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
