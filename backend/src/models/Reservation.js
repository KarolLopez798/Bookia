// Reserva de una unidad de un libro en una librería (FR-026 a FR-033, data-model.md § Reservation).
// Conserva copias del título y de la librería para que el historial siga siendo legible
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, isInteger, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

export const RESERVATION_STATUSES = [
  'pending',
  'accepted',
  'rejected',
  'cancelled',
  'picked_up',
  'expired',
];
export const ACTIVE_STATUSES = ['pending', 'accepted'];
export const CLOSE_REASONS = [
  'user_cancelled',
  'store_cancelled',
  'store_rejected',
  'store_suspended',
  'pending_expired',
  'pickup_expired',
  'book_removed',
  'store_removed',
  'account_deactivated',
  'account_role_changed',
  'picked_up',
];

const copy = (label) => ({ type: String, required: [true, `${label} es obligatorio`], trim: true });
const optionalDate = { type: Date, default: null };

const reservationSchema = new mongoose.Schema(
  {
    user_id: { type: ObjectId, ref: 'User', required: [true, 'El lector es obligatorio'] },
    book_id: { type: ObjectId, ref: 'Book', required: [true, 'El libro es obligatorio'] },
    store_id: { type: ObjectId, ref: 'Store', required: [true, 'La librería es obligatoria'] },
    // Copias tomadas al solicitar la reserva
    book_title: copy('El título'),
    store_name: copy('El nombre de la librería'),
    store_address: copy('La dirección de la librería'),
    // Precio de la librería en el momento de la solicitud (FR-026)
    price_cents: {
      type: Number,
      required: [true, 'El precio es obligatorio'],
      min: [0, 'El precio no puede ser negativo'],
      validate: isInteger,
    },
    status: { type: String, enum: RESERVATION_STATUSES, default: 'pending' },
    // true mientras está pendiente o aceptada; lo usa el índice único parcial
    is_active: { type: Boolean, default: true },
    // pending: solicitud + PENDING_TTL_DAYS; accepted: fecha límite de recogida; final: null
    expires_at: optionalDate,
    accepted_at: optionalDate,
    // Coincide con expires_at mientras está aceptada y se conserva después
    pickup_deadline: optionalDate,
    closed_at: optionalDate,
    close_reason: { type: String, enum: [...CLOSE_REASONS, null], default: null },
    close_note: {
      type: String,
      trim: true,
      minlength: [1, 'El motivo no puede estar vacío'],
      maxlength: [500, 'El motivo no puede superar 500 caracteres'],
      default: null,
    },
    // null si la cierra el sistema
    closed_by: { type: ObjectId, ref: 'User', default: null },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

// Una sola reserva activa del mismo libro en la misma librería por lector (FR-027)
reservationSchema.index(
  { user_id: 1, book_id: 1, store_id: 1 },
  { unique: true, partialFilterExpression: { is_active: true } },
);
reservationSchema.index({ user_id: 1, created_at: -1 });
reservationSchema.index({ store_id: 1, status: 1, created_at: -1 });
reservationSchema.index({ is_active: 1, expires_at: 1 });
reservationSchema.index({ book_id: 1, is_active: 1 });

reservationSchema.plugin(ownerPolicy, { owners: { user_id: 'userId', store_id: 'storeId' } });

export const Reservation = mongoose.model('Reservation', reservationSchema, 'reservations');
