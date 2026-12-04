// Notificación interna de una cuenta (FR-034 y FR-035, research V2-R9). No se envía por correo,
// SMS ni ningún otro canal; en V2 no caducan
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;

export const NOTIFICATION_TYPES = [
  'reservation_requested',
  'reservation_accepted',
  'reservation_rejected',
  'reservation_cancelled',
  'reservation_expired',
  'reservation_picked_up',
  'application_approved',
  'application_rejected',
  // Destinatario: la cuenta de la librería suspendida
  'store_suspended',
  // Destinatario: la librería que propuso un precio alto (T111)
  'price_review_approved',
  'price_review_rejected',
];
export const MAX_MESSAGE_LENGTH = 300;

const notificationSchema = new mongoose.Schema(
  {
    user_id: { type: ObjectId, ref: 'User', required: [true, 'El destinatario es obligatorio'] },
    type: { type: String, enum: NOTIFICATION_TYPES, required: [true, 'El tipo es obligatorio'] },
    message: {
      type: String,
      required: [true, 'El texto es obligatorio'],
      trim: true,
      maxlength: [MAX_MESSAGE_LENGTH, `El texto no puede superar ${MAX_MESSAGE_LENGTH} caracteres`],
    },
    // Ruta de la SPA a la que lleva el aviso, por ejemplo /me/reservations
    link: { type: String, default: null },
    entity_type: { type: String, default: null },
    entity_id: { type: ObjectId, default: null },
    read_at: { type: Date, default: null },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

notificationSchema.index({ user_id: 1, created_at: -1 });
notificationSchema.index({ user_id: 1, read_at: 1 });

notificationSchema.plugin(ownerPolicy, { owners: { user_id: 'userId' } });

export const Notification = mongoose.model('Notification', notificationSchema, 'notifications');
