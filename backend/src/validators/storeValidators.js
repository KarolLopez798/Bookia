// Validación de establecimientos e inventario (contracts/rest-api.md § Puntos de venta)
import { z } from 'zod';
import { PHONE_PATTERN } from '../models/Store.js';
import { atLeastOneField, nonNegativeInt, objectIdSchema, requiredText } from './common.js';

const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis');

const storeFields = {
  name: requiredText(150),
  address: requiredText(300),
  opening_hours: requiredText(300),
  phone: phoneSchema.optional(),
};

export const createStoreSchema = z.strictObject(storeFields);

// En PATCH, phone: null quita el teléfono (igual que publication_year: null en los libros)
export const updateStoreSchema = atLeastOneField(
  z.strictObject({ ...storeFields, phone: phoneSchema.nullable().optional() }).partial(),
);

// En V2 el precio de la librería es obligatorio (FR-021): no admite null
export const storeBookCreateSchema = z.strictObject({
  book_id: objectIdSchema,
  stock: nonNegativeInt,
  store_price_cents: nonNegativeInt,
});

export const storeBookUpdateSchema = atLeastOneField(
  z.strictObject({
    stock: nonNegativeInt.optional(),
    store_price_cents: nonNegativeInt.optional(),
  }),
);

export const storeBookParamsSchema = z.strictObject({
  id: objectIdSchema,
  bookId: objectIdSchema,
});
