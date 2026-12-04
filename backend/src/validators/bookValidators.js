// Validación de las peticiones de libros (specs/002-bookia-v2/contracts/rest-api.md § Catálogo)
import { z } from 'zod';
import { MAX_AUTHORS, MIN_PUBLICATION_YEAR } from '../models/Book.js';
import { ENV } from '../config/env.js';
import { isAllowedCoverUrl } from '../utils/contentSecurityPolicy.js';
import { isValidIsbn } from '../utils/isbn.js';
import {
  atLeastOneField,
  priceCentsSchema,
  objectIdSchema,
  paginationQuerySchema,
  requiredText,
  searchTermSchema,
} from './common.js';

const centsQuery = z.coerce.number().int('Debe ser un número entero').min(0).optional();

export const listBooksQuerySchema = paginationQuerySchema
  .extend({
    q: searchTermSchema,
    genre: z
      .string()
      .regex(/^[a-z0-9-]+$/, 'Género no válido')
      .optional(),
    author_id: objectIdSchema.optional(),
    // Solo libros con al menos una oferta disponible en una librería activa (FR-011)
    available: z.enum(['true']).optional(),
    min_price: centsQuery,
    max_price: centsQuery,
    sort: z.enum(['title', 'newest']).default('title'),
  })
  .refine(
    ({ min_price, max_price }) =>
      min_price === undefined || max_price === undefined || min_price <= max_price,
    { message: 'El precio mínimo no puede ser mayor que el máximo', path: ['max_price'] },
  );

export const duplicatesQuerySchema = z.strictObject({
  isbn: z.string().trim().max(20).optional(),
  title: requiredText(300),
  // Nombres de autores separados por comas, tal como los escribe la persona. Sin repetidos y como
  // mucho MAX_AUTHORS, igual que en un libro: cada nombre cuesta una búsqueda en el índice
  // (revisión de seguridad de M3, hallazgo M1)
  author_names: z
    .string()
    .max(1000)
    .optional()
    .transform((value) => [
      ...new Set(
        (value ?? '')
          .split(',')
          .map((name) => name.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(z.string()).max(MAX_AUTHORS, `Como máximo ${MAX_AUTHORS} autores`)),
});

const authorIdsSchema = z
  .array(objectIdSchema)
  .min(1, 'Indica al menos un autor')
  .max(MAX_AUTHORS, `Como máximo ${MAX_AUTHORS} autores`)
  .refine((ids) => new Set(ids).size === ids.length, 'Un autor no puede repetirse');

const publicationYearSchema = z
  .number()
  .int()
  .min(MIN_PUBLICATION_YEAR)
  .refine((year) => year <= new Date().getFullYear() + 1, 'Año de publicación no válido');

const coverUrlSchema = z
  .string()
  .trim()
  .max(500, 'La dirección no puede superar 500 caracteres')
  .regex(/^https:\/\/\S+$/, 'La portada debe ser una dirección https://')
  // T108: solo dominios de COVER_HOSTS, los mismos que admite la CSP de la SPA
  .refine(
    (value) => isAllowedCoverUrl(value, ENV.COVER_HOSTS),
    `La portada debe venir de un dominio permitido: ${ENV.COVER_HOSTS.join(', ')}`,
  );

// ISBN opcional (FR-015): si se indica, tiene que ser válido
const isbnSchema = z.string().trim().refine(isValidIsbn, 'ISBN no válido');

const bookFields = {
  title: requiredText(300),
  author_ids: authorIdsSchema,
  genre_id: objectIdSchema,
  isbn: isbnSchema.nullable().optional(),
  price_cents: priceCentsSchema.nullable().optional(),
  cover_url: coverUrlSchema.nullable().optional(),
  // V3: id que devolvió POST /covers
  cover_file_id: objectIdSchema.nullable().optional(),
  description: z.string().trim().max(5000).optional(),
  publisher_id: objectIdSchema.nullable().optional(),
  publication_year: publicationYearSchema.optional(),
};

const oneCover = [
  ({ cover_url, cover_file_id }) => !(cover_url && cover_file_id),
  { message: 'Elige una imagen subida o una dirección, no las dos', path: ['cover_url'] },
];

// confirm_distinct: la persona confirma que no es ninguno de los posibles duplicados (FR-016)
export const createBookSchema = z
  .strictObject({ ...bookFields, confirm_distinct: z.boolean().optional() })
  .refine(...oneCover);

// En PATCH, null quita los opcionales (ISBN, precio de referencia, portada, editorial y año)
export const updateBookSchema = atLeastOneField(
  z
    .strictObject({ ...bookFields, publication_year: publicationYearSchema.nullable().optional() })
    .partial(),
).refine(...oneCover);
