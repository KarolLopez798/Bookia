// Validación de los paneles del administrador y del registro de acciones (contracts/rest-api.md
// § Paneles y registro)
import { z } from 'zod';
import { AUDIT_ENTITY_TYPES } from '../models/AuditLog.js';
import { paginationQuerySchema, searchTermSchema } from './common.js';

export const reviewStatsQuerySchema = paginationQuerySchema.extend({
  q: searchTermSchema,
  sort: z.enum(['reviews', 'rating', 'title']).default('reviews'),
});

export const auditLogsQuerySchema = paginationQuerySchema.extend({
  entity_type: z.enum(AUDIT_ENTITY_TYPES).optional(),
});
