// Validación de «Mi librería» (contracts/rest-api.md § Mi librería). Esquemas estrictos: nunca
// aceptan un store_id, porque la tienda sale siempre de la sesión (research V2-R1, FR-024)
import { z } from 'zod';
import { MAX_PICKUP_DAYS, MIN_PICKUP_DAYS, PHONE_PATTERN } from '../models/Store.js';
import { ITEM_CONDITIONS } from '../models/StoreBook.js';
import {
  atLeastOneField,
  priceCentsSchema,
  stockSchema,
  objectIdSchema,
  paginationQuerySchema,
  requiredText,
  searchTermSchema,
} from './common.js';

const phoneSchema = z
  .string()
  .trim()
  .regex(PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis');

// El nombre y la dirección los decide la solicitud aprobada; la librería edita lo operativo
export const updateMyStoreSchema = atLeastOneField(
  z.strictObject({
    opening_hours: requiredText(300).optional(),
    phone: phoneSchema.optional(),
    pickup_window_days: z
      .number()
      .int('Debe ser un número entero')
      .min(MIN_PICKUP_DAYS, `El plazo mínimo es de ${MIN_PICKUP_DAYS} día`)
      .max(MAX_PICKUP_DAYS, `El plazo máximo es de ${MAX_PICKUP_DAYS} días`)
      .optional(),
  }),
);

export const listMyBooksQuerySchema = paginationQuerySchema.extend({ q: searchTermSchema });

// Ficha local de la oferta: no altera la ficha global del libro (FR-021)
const localFields = {
  local_description: z.string().trim().max(2000).nullable().optional(),
  edition_notes: z.string().trim().max(300).nullable().optional(),
  item_condition: z.enum(ITEM_CONDITIONS).optional(),
};

export const myStoreBookCreateSchema = z.strictObject({
  book_id: objectIdSchema,
  stock: stockSchema,
  store_price_cents: priceCentsSchema,
  ...localFields,
});

export const myStoreBookUpdateSchema = atLeastOneField(
  z.strictObject({
    stock: stockSchema.optional(),
    store_price_cents: priceCentsSchema.optional(),
    ...localFields,
  }),
);

export const bookIdParamSchema = z.strictObject({ bookId: objectIdSchema });
