// Librería (establecimiento) donde se puede conseguir un libro (FR-019 a FR-025, FR-036)
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { ownerPolicy } from '../security/ownerPolicy.js';
import { TIMESTAMPS, isInteger, jsonOptions } from './schemaOptions.js';

const { ObjectId } = mongoose.Schema.Types;
export const PHONE_PATTERN = /^[0-9 +\-()]{1,30}$/;
export const STORE_STATUSES = ['active', 'suspended'];
export const MIN_PICKUP_DAYS = 1;
export const MAX_PICKUP_DAYS = 14;
const DEFAULT_PICKUP_DAYS = ENV.DEFAULT_PICKUP_DAYS;

const requiredText = (label, max) => ({
  type: String,
  required: [true, `${label} es obligatorio`],
  trim: true,
  minlength: [1, `${label} es obligatorio`],
  maxlength: [max, `${label} no puede superar ${max} caracteres`],
});

const storeSchema = new mongoose.Schema(
  {
    name: requiredText('El nombre', 150),
    // La dirección incluye la ciudad, por ejemplo "…, Centro, 73160 Huauchinango, Pue."
    address: requiredText('La dirección', 300),
    opening_hours: requiredText('El horario', 300),
    phone: {
      type: String,
      trim: true,
      match: [PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis'],
    },
    // Cuenta de librería propietaria; null en las tiendas de V1 sin propietario (FR-025)
    owner_user_id: { type: ObjectId, ref: 'User', default: null },
    status: { type: String, enum: STORE_STATUSES, default: 'active' },
    suspended_at: { type: Date, default: null },
    suspension_reason: {
      type: String,
      trim: true,
      maxlength: [500, 'El motivo no puede superar 500 caracteres'],
      default: null,
    },
    // Plazo de recogida de las reservas aceptadas (FR-023)
    pickup_window_days: {
      type: Number,
      default: DEFAULT_PICKUP_DAYS,
      min: [MIN_PICKUP_DAYS, `El plazo mínimo es de ${MIN_PICKUP_DAYS} día`],
      max: [MAX_PICKUP_DAYS, `El plazo máximo es de ${MAX_PICKUP_DAYS} días`],
      validate: isInteger,
    },
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions(['created_at', 'updated_at']) },
);

storeSchema.index({ name: 1 });
storeSchema.index({ status: 1, name: 1 });
// Una cuenta de librería tiene como mucho un establecimiento (research V2-R1)
storeSchema.index(
  { owner_user_id: 1 },
  { unique: true, partialFilterExpression: { owner_user_id: { $type: 'objectId' } } },
);
// T098: una igualdad sobre owner_user_id no activa el índice parcial anterior (su filtro es
// $type: 'objectId'); loadOwnStore busca la tienda de la sesión en cada petición de librería
storeSchema.index({ owner_user_id: 1 }, { name: 'owner_user_id_lookup' });

storeSchema.plugin(ownerPolicy, { owners: { owner_user_id: 'userId' }, publicRead: true });

export const Store = mongoose.model('Store', storeSchema, 'stores');
