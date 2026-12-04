// Validación de la gestión de usuarios (V3, contracts/rest-api.md § Gestión de usuarios)
import { z } from 'zod';
import { ROLES, USER_STATUSES } from '../models/User.js';
import { paginationQuerySchema, requiredText, searchTermSchema } from './common.js';

export const listUsersQuerySchema = paginationQuerySchema.extend({
  q: searchTermSchema,
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
});

export const deactivateUserSchema = z.strictObject({ reason: requiredText(300).optional() });
