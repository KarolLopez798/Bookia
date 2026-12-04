// Validación de reservas y notificaciones (contracts/rest-api.md § Reservas y § Mi librería).
// Esquemas estrictos: el precio, el lector y las copias los pone siempre el servidor
import { z } from 'zod';
import { RESERVATION_STATUSES } from '../models/Reservation.js';
import { objectIdSchema, paginationQuerySchema, requiredText } from './common.js';

export const createReservationSchema = z.strictObject({
  book_id: objectIdSchema,
  store_id: objectIdSchema,
});

export const listReservationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(RESERVATION_STATUSES).optional(),
});

// Rechazar admite una nota opcional; una nota vacía cuenta como ausente
export const rejectReservationSchema = z.strictObject({
  note: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((note) => note || undefined),
});

// Cancelar una aceptada exige el motivo (FR-031)
export const cancelReservationSchema = z.strictObject({ note: requiredText(500) });

// unread=1: solo las no leídas (V3; la usa el service worker de los avisos push)
export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unread: z.literal('1').optional(),
});
