// Portadas subidas: /api/covers (V3). Suben el administrador y las librerías activas, que las usan al
// proponer un título; las imágenes son públicas, como el catálogo
import express, { Router } from 'express';
import { getCover, uploadCover } from '../controllers/coversController.js';
import { authenticate } from '../middlewares/authenticate.js';
import { forStoreRole, loadOwnStore } from '../middlewares/loadOwnStore.js';
import { uploadRateLimit } from '../middlewares/rateLimit.js';
import { requireActiveStore } from '../middlewares/requireActiveStore.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { HttpError } from '../utils/httpError.js';
import { idParamSchema } from '../validators/common.js';

export const coversRoutes = Router();

const readImage = express.raw({
  type: ['image/jpeg', 'image/png', 'image/webp'],
  limit: '5mb',
});

function tooLarge(error, _req, _res, next) {
  if (error?.type !== 'entity.too.large') return next(error);
  next(new HttpError(413, 'IMAGE_TOO_LARGE', 'La imagen no puede pesar más de 5 MB'));
}

coversRoutes.post(
  '/',
  authenticate,
  requireRole('store', 'admin'),
  forStoreRole(loadOwnStore),
  forStoreRole(requireActiveStore),
  uploadRateLimit,
  readImage,
  tooLarge,
  uploadCover,
);
coversRoutes.get('/:id', validate({ params: idParamSchema }), getCover);
