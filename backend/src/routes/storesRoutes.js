// Administración de librerías: /api/stores (solo admin). El inventario de cada tienda lo gestiona
// su propietario en /api/myStore
import { Router } from 'express';
import {
  activateStore,
  assignOwner,
  deleteStore,
  getStore,
  getStoreDeletionImpact,
  listStores,
  suspendStore,
} from '../controllers/adminStoresController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  assignOwnerSchema,
  listStoresQuerySchema,
  suspendStoreSchema,
} from '../validators/storeValidators.js';

export const storesRoutes = Router();

storesRoutes.use(authenticate, requireRole('admin'));

storesRoutes.get('/', validate({ query: listStoresQuerySchema }), listStores);
storesRoutes.get('/:id', validate({ params: idParamSchema }), getStore);
storesRoutes.post(
  '/:id/suspend',
  validate({ params: idParamSchema, body: suspendStoreSchema }),
  suspendStore,
);
storesRoutes.post('/:id/activate', validate({ params: idParamSchema }), activateStore);
storesRoutes.post(
  '/:id/assignOwner',
  validate({ params: idParamSchema, body: assignOwnerSchema }),
  assignOwner,
);
storesRoutes.get(
  '/:id/deletionImpact',
  validate({ params: idParamSchema }),
  getStoreDeletionImpact,
);
storesRoutes.delete('/:id', validate({ params: idParamSchema }), deleteStore);
