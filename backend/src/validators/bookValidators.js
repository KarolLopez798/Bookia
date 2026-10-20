// Validación de las peticiones de libros (contracts/rest-api.md § Libros)
import { z } from 'zod';
import { MAX_AUTHORS, MIN_PUBLICATION_YEAR } from '../models/Book.js';
import { isValidIsbn } from '../utils/isbn.js';
import {
  atLeastOneField,
  nonNegativeInt,
  objectIdSchema,
  paginationQuerySchema,
  requiredText,
  searchTermSchema,
} from './common.js';

export const listBooksQuerySchema = paginationQuerySchema.extend({
  q: searchTermSchema,
  genre: z
    .string()
    .regex(/^[a-z0-9-]+$/, 'Género no válido')
    .optional(),
  author_id: objectIdSchema.optional(),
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

const bookFields = {
  title: requiredText(300),
  author_ids: authorIdsSchema,
  genre_id: objectIdSchema,
  isbn: z.string().trim().refine(isValidIsbn, 'ISBN no válido'),
  price_cents: nonNegativeInt,
  description: z.string().trim().max(5000).optional(),
  publisher_id: objectIdSchema.nullable().optional(),
  publication_year: publicationYearSchema.optional(),
};

export const createBookSchema = z.strictObject(bookFields);

// En PATCH, publication_year: null quita el año, igual que publisher_id: null quita la editorial
export const updateBookSchema = atLeastOneField(
  z
    .strictObject({ ...bookFields, publication_year: publicationYearSchema.nullable().optional() })
    .partial(),
);
