// Punto de venta (establecimiento) donde se puede conseguir un libro (FR-018)
import mongoose from 'mongoose';
import { TIMESTAMPS, jsonOptions } from './schemaOptions.js';

export const PHONE_PATTERN = /^[0-9 +\-()]{1,30}$/;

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
  },
  { timestamps: TIMESTAMPS, toJSON: jsonOptions(['created_at', 'updated_at']) },
);

storeSchema.index({ name: 1 });

export const Store = mongoose.model('Store', storeSchema, 'stores');
