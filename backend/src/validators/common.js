// Esquemas zod reutilizables: ids, paginación y textos
import { z } from 'zod';
import { MAX_PRICE_CENTS, MAX_STOCK } from '../models/limits.js';
import { MAX_LIMIT } from '../utils/pagination.js';

// Mensajes de error de zod en español
z.config(z.locales.es());

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Identificador no válido');

export const idParamSchema = z.strictObject({ id: objectIdSchema });

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(20),
});

/** Texto obligatorio recortado con longitud máxima. */
export const requiredText = (max) => z.string().trim().min(1, 'Es obligatorio').max(max);

/** Término de búsqueda opcional (se trata siempre como texto literal). */
export const searchTermSchema = z.string().trim().min(1).max(100).optional();

/** Entero no negativo: importes en centavos y unidades de stock. */
export const nonNegativeInt = z.number().int('Debe ser un número entero').min(0);

/** Stock de una oferta: entero de 0 a MAX_STOCK (T109). */
export const stockSchema = nonNegativeInt.max(MAX_STOCK, `Como máximo ${MAX_STOCK} unidades`);

/** Precio en centavos: entero de 0 a MAX_PRICE_CENTS, es decir, $10,000.00 (T110). */
export const priceCentsSchema = nonNegativeInt.max(
  MAX_PRICE_CENTS,
  'El precio no puede superar $10,000.00',
);

/** Exige al menos un campo en las actualizaciones parciales. */
export const atLeastOneField = (schema) =>
  schema.refine((value) => Object.keys(value).length > 0, 'Indica al menos un campo');
