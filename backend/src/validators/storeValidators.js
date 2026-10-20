// Validación de establecimientos e inventario (contracts/rest-api.md § Puntos de venta)
import { z } from 'zod';
import { PHONE_PATTERN } from '../models/Store.js';
import { atLeastOneField, nonNegativeInt, objectIdSchema, requiredText } from './common.js';

const storeFields = {
  name: requiredText(150),
  address: requiredText(300),
  opening_hours: requiredText(300),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis')
    .optional(),
};

export const createStoreSchema = z.strictObject(storeFields);

export const updateStoreSchema = atLeastOneField(z.strictObject(storeFields).partial());

export const storeBookCreateSchema = z.strictObject({
  book_id: objectIdSchema,
  stock: nonNegativeInt,
  store_price_cents: nonNegativeInt.nullable().optional(),
});

export const storeBookUpdateSchema = atLeastOneField(
  z.strictObject({
    stock: nonNegativeInt.optional(),
    store_price_cents: nonNegativeInt.nullable().optional(),
  }),
);

export const storeBookParamsSchema = z.strictObject({
  id: objectIdSchema,
  bookId: objectIdSchema,
});
