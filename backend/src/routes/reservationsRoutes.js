// Reservas del lector: /api/reservations (contracts/rest-api.md § Reservas del lector)
import { Router } from 'express';
import {
  cancelMyReservation,
  listMyReservations,
  reserve,
} from '../controllers/reservationsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { requireVerifiedEmail } from '../middlewares/requireVerifiedEmail.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  createReservationSchema,
  listReservationsQuerySchema,
} from '../validators/reservationValidators.js';

export const reservationsRoutes = Router();

reservationsRoutes.use(authenticate, requireRole('user'));

reservationsRoutes.post(
  '/',
  requireVerifiedEmail,
  validate({ body: createReservationSchema }),
  reserve,
);
reservationsRoutes.get(
  '/mine',
  validate({ query: listReservationsQuerySchema }),
  listMyReservations,
);
reservationsRoutes.post('/:id/cancel', validate({ params: idParamSchema }), cancelMyReservation);
