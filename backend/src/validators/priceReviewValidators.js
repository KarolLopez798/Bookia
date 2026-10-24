// Validación de la cola de revisión de precios (contracts/rest-api.md § Revisión de precios)
import { z } from 'zod';
import { MAX_REJECTION_REASON, PRICE_REVIEW_STATUSES } from '../models/PriceReview.js';
import { paginationQuerySchema, requiredText } from './common.js';

export const listPriceReviewsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(PRICE_REVIEW_STATUSES).optional(),
});

// El motivo y los detalles del rechazo le llegan a la librería en el aviso
export const rejectPriceReviewSchema = z.strictObject({
  reason: requiredText(MAX_REJECTION_REASON),
});
