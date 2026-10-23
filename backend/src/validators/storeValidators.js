// Validación de la administración de librerías (contracts/rest-api.md § Administración de
// librerías). En V2 el administrador no crea ni edita tiendas: nacen al aprobar una solicitud
import { z } from 'zod';
import { STORE_STATUSES } from '../models/Store.js';
import { objectIdSchema, paginationQuerySchema } from './common.js';

export const listStoresQuerySchema = paginationQuerySchema.extend({
  status: z.enum(STORE_STATUSES).optional(),
  // owner=none: solo las tiendas de V1 sin propietario (FR-025)
  owner: z.literal('none').optional(),
});

export const assignOwnerSchema = z.strictObject({ user_id: objectIdSchema });
