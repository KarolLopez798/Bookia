// Validación de las solicitudes de librería (contracts/rest-api.md § Solicitudes de librería)
import { z } from 'zod';
import { APPLICATION_STATUSES } from '../models/StoreApplication.js';
import { PHONE_PATTERN } from '../models/Store.js';
import { paginationQuerySchema, requiredText } from './common.js';

export const createApplicationSchema = z.strictObject({
  store_name: requiredText(150),
  address: requiredText(300),
  opening_hours: requiredText(300),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN, 'El teléfono solo admite dígitos, espacios, +, - y paréntesis'),
  message: z.string().trim().max(1000).optional(),
});

export const listApplicationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(APPLICATION_STATUSES).optional(),
});

export const rejectApplicationSchema = z.strictObject({ reason: requiredText(500) });
