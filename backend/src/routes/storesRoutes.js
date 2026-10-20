// Rutas de puntos de venta e inventario: /api/stores (solo admin)
import { Router } from 'express';
import {
  addStoreBook,
  listStoreBooks,
  removeStoreBook,
  updateStoreBook,
} from '../controllers/storeBooksController.js';
import {
  createStore,
  deleteStore,
  getStore,
  getStoreDeletionImpact,
  listStores,
  updateStore,
} from '../controllers/storesController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema, paginationQuerySchema } from '../validators/common.js';
import {
  createStoreSchema,
  storeBookCreateSchema,
  storeBookParamsSchema,
  storeBookUpdateSchema,
  updateStoreSchema,
} from '../validators/storeValidators.js';

export const storesRoutes = Router();

// Todas las rutas de establecimientos son de administración (contracts/rest-api.md)
storesRoutes.use(authenticate, requireRole('admin'));

storesRoutes.get('/', validate({ query: paginationQuerySchema }), listStores);
storesRoutes.post('/', validate({ body: createStoreSchema }), createStore);
storesRoutes.get('/:id', validate({ params: idParamSchema }), getStore);
storesRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: updateStoreSchema }),
  updateStore,
);
storesRoutes.get(
  '/:id/deletionImpact',
  validate({ params: idParamSchema }),
  getStoreDeletionImpact,
);
storesRoutes.delete('/:id', validate({ params: idParamSchema }), deleteStore);

storesRoutes.get(
  '/:id/books',
  validate({ params: idParamSchema, query: paginationQuerySchema }),
  listStoreBooks,
);
storesRoutes.post(
  '/:id/books',
  validate({ params: idParamSchema, body: storeBookCreateSchema }),
  addStoreBook,
);
storesRoutes.patch(
  '/:id/books/:bookId',
  validate({ params: storeBookParamsSchema, body: storeBookUpdateSchema }),
  updateStoreBook,
);
storesRoutes.delete(
  '/:id/books/:bookId',
  validate({ params: storeBookParamsSchema }),
  removeStoreBook,
);
