// Notificaciones de cualquier cuenta: /api/notifications (contracts/rest-api.md § Notificaciones)
import { Router } from 'express';
import {
  listNotifications,
  markAllRead,
  markRead,
  unreadCount,
} from '../controllers/notificationsController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import { listNotificationsQuerySchema } from '../validators/reservationValidators.js';

export const notificationsRoutes = Router();

notificationsRoutes.use(authenticate, requireRole('user', 'store', 'admin'));

notificationsRoutes.get('/', validate({ query: listNotificationsQuerySchema }), listNotifications);
notificationsRoutes.get('/unreadCount', unreadCount);
notificationsRoutes.post('/readAll', markAllRead);
notificationsRoutes.post('/:id/read', validate({ params: idParamSchema }), markRead);
