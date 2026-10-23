// Rutas de la librería de la sesión: /api/myStore (research V2-R1). Las reservas llegan en M4
import { Router } from 'express';
import { getMyStore, updateMyStore } from '../controllers/myStoreController.js';
import {
  addMyBook,
  listMyBooks,
  removeMyBook,
  updateMyBook,
} from '../controllers/myStoreBooksController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { loadOwnStore } from '../middlewares/loadOwnStore.js';
import { requireActiveStore } from '../middlewares/requireActiveStore.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import {
  bookIdParamSchema,
  listMyBooksQuerySchema,
  myStoreBookCreateSchema,
  myStoreBookUpdateSchema,
  updateMyStoreSchema,
} from '../validators/myStoreValidators.js';

export const myStoreRoutes = Router();

// Toda ruta de librería: sesión, rol store y su propia tienda; las escrituras, tienda activa
myStoreRoutes.use(authenticate, requireRole('store'), loadOwnStore);

myStoreRoutes.get('/', getMyStore);
myStoreRoutes.patch(
  '/',
  requireActiveStore,
  validate({ body: updateMyStoreSchema }),
  updateMyStore,
);

myStoreRoutes.get('/books', validate({ query: listMyBooksQuerySchema }), listMyBooks);
myStoreRoutes.post(
  '/books',
  requireActiveStore,
  validate({ body: myStoreBookCreateSchema }),
  addMyBook,
);
myStoreRoutes.patch(
  '/books/:bookId',
  requireActiveStore,
  validate({ params: bookIdParamSchema, body: myStoreBookUpdateSchema }),
  updateMyBook,
);
myStoreRoutes.delete(
  '/books/:bookId',
  requireActiveStore,
  validate({ params: bookIdParamSchema }),
  removeMyBook,
);
