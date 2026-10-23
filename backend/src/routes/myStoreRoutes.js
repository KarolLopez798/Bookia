// Rutas de la librería de la sesión: /api/myStore (research V2-R1), con su inventario y sus
// reservas (M4)
import { Router } from 'express';
import { getMyStore, updateMyStore } from '../controllers/myStoreController.js';
import {
  addMyBook,
  listMyBooks,
  removeMyBook,
  updateMyBook,
} from '../controllers/myStoreBooksController.js';
import {
  acceptReservation,
  cancelReservation,
  listStoreReservations,
  pickupReservation,
  rejectReservation,
} from '../controllers/myStoreReservationsController.js';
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
import { idParamSchema } from '../validators/common.js';
import {
  cancelReservationSchema,
  listReservationsQuerySchema,
  rejectReservationSchema,
} from '../validators/reservationValidators.js';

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

myStoreRoutes.get(
  '/reservations',
  validate({ query: listReservationsQuerySchema }),
  listStoreReservations,
);
myStoreRoutes.post(
  '/reservations/:id/accept',
  requireActiveStore,
  validate({ params: idParamSchema }),
  acceptReservation,
);
// D7: una librería suspendida solo puede confirmar recogidas; rechazar y cancelar exigen la
// tienda activa igual que aceptar (decisión de M4)
myStoreRoutes.post(
  '/reservations/:id/reject',
  requireActiveStore,
  validate({ params: idParamSchema, body: rejectReservationSchema }),
  rejectReservation,
);
myStoreRoutes.post(
  '/reservations/:id/cancel',
  requireActiveStore,
  validate({ params: idParamSchema, body: cancelReservationSchema }),
  cancelReservation,
);
myStoreRoutes.post(
  '/reservations/:id/pickup',
  validate({ params: idParamSchema }),
  pickupReservation,
);
