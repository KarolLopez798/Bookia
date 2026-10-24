// Validación de reseñas y reportes (contracts/rest-api.md § Reseñas y reportes; FR-041, FR-047).
// Esquemas estrictos: el autor, el libro y el estado salen siempre de la sesión y de la ruta
import { z } from 'zod';
import { MAX_COMMENT_LENGTH, MAX_RATING, MIN_RATING } from '../models/Review.js';
import {
  MAX_REPORT_DESCRIPTION,
  MAX_RESOLUTION_NOTE,
  REPORT_REASONS,
  REPORT_STATUSES,
} from '../models/ReviewReport.js';
import { atLeastOneField, paginationQuerySchema } from './common.js';

const ratingSchema = z
  .number({ error: 'La calificación debe ser un número de 1 a 5' })
  .int('La calificación debe ser un número entero')
  .min(MIN_RATING, `La calificación mínima es ${MIN_RATING}`)
  .max(MAX_RATING, `La calificación máxima es ${MAX_RATING}`);

const commentSchema = z
  .string({ error: 'El comentario es obligatorio' })
  .trim()
  .min(1, 'El comentario es obligatorio')
  .max(MAX_COMMENT_LENGTH, `El comentario no puede superar ${MAX_COMMENT_LENGTH} caracteres`);

export const createReviewSchema = z.strictObject({ rating: ratingSchema, comment: commentSchema });

export const updateReviewSchema = atLeastOneField(
  z.strictObject({ rating: ratingSchema.optional(), comment: commentSchema.optional() }),
);

export const listReviewsQuerySchema = paginationQuerySchema;

// La descripción es opcional salvo con «Otro»; un texto vacío cuenta como ausente
export const createReportSchema = z
  .strictObject({
    reason: z.enum(REPORT_REASONS, { error: 'Elige un motivo de la lista' }),
    description: z
      .string()
      .trim()
      .max(
        MAX_REPORT_DESCRIPTION,
        `La descripción no puede superar ${MAX_REPORT_DESCRIPTION} caracteres`,
      )
      .optional(),
  })
  .superRefine(({ reason, description }, ctx) => {
    if (reason === 'other' && !description) {
      ctx.addIssue({
        code: 'custom',
        path: ['description'],
        message: 'Describe el motivo del reporte',
      });
    }
  })
  .transform(({ reason, description }) => ({ reason, description: description || null }));

// Moderación del administrador (M6). La nota es opcional; vacía, se trata como ausente
const noteSchema = z
  .string()
  .trim()
  .max(MAX_RESOLUTION_NOTE, `La nota no puede superar ${MAX_RESOLUTION_NOTE} caracteres`)
  .optional()
  .transform((note) => note || undefined);

export const moderationSchema = z.strictObject({
  action: z.enum(['hide', 'unhide', 'delete'], { error: 'Acción no válida' }),
  note: noteSchema,
});

export const dismissReportSchema = z.strictObject({ note: noteSchema });

export const listReportsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(REPORT_STATUSES).default('pending'),
});
