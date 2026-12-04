// Solicitud de un lector para convertir su cuenta en cuenta de librería (FR-019, FR-020)
import mongoose from 'mongoose';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { PHONE_PATTERN } from './Store.js';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
export const APPLICATION_STATUSES = ['pending', 'approved', 'rejected'];

const requiredText = (label, max) => ({
  type: String,
  required: [true, `${label} es obligatorio`],
  trim: true,
  minlength: [1, `${label} es obligatorio`],
  maxlength: [max, `${label} no puede superar ${max} caracteres`],
});

const storeApplicationSchema = new mongoose.Schema(
  {
    user_id: { type: ObjectId, ref: 'User', required: [true, 'El solicitante es obligatorio'] },
    store_name: requiredText('El nombre', 150),
    address: requiredText('La dirección', 300),
    opening_hours: requiredText('El horario', 300),
    phone: {
      ...requiredText('El teléfono', 30),
      match: [PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis'],
    },
    message: {
      type: String,
      trim: true,
      maxlength: [1000, 'El mensaje no puede superar 1000 caracteres'],
    },
    // pending → approved | rejected, una sola vez; las dos son finales (data-model.md)
    status: { type: String, enum: APPLICATION_STATUSES, default: 'pending' },
    rejection_reason: {
      type: String,
      trim: true,
      maxlength: [500, 'El motivo no puede superar 500 caracteres'],
      default: null,
    },
    decided_by: { type: ObjectId, ref: 'User', default: null },
    decided_at: { type: Date, default: null },
    // Establecimiento creado (o asignado) al aprobar
    store_id: { type: ObjectId, ref: 'Store', default: null },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions() },
);

// Como mucho una solicitud pendiente por lector (FR-019, research V2-R14)
storeApplicationSchema.index(
  { user_id: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);
storeApplicationSchema.index({ status: 1, created_at: -1 });

storeApplicationSchema.plugin(ownerPolicy, { owners: { user_id: 'userId' } });

export const StoreApplication = mongoose.model(
  'StoreApplication',
  storeApplicationSchema,
  'store_applications',
);
