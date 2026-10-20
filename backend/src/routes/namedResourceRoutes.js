// Rutas comunes de autores y editoriales: lectura pública, escritura solo admin
import { Router } from 'express';
import { authenticate } from '../middlewares/authenticate.js';
import { requireRole } from '../middlewares/requireRole.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.js';
import {
  listNamedQuerySchema,
  namedEntityBodySchema,
} from '../validators/namedEntityValidators.js';

export function createNamedResourceRoutes(controller) {
  const router = Router();
  const adminOnly = [authenticate, requireRole('admin')];

  router.get('/', validate({ query: listNamedQuerySchema }), controller.list);
  router.get('/:id', validate({ params: idParamSchema }), controller.get);
  router.post('/', ...adminOnly, validate({ body: namedEntityBodySchema }), controller.create);
  router.patch(
    '/:id',
    ...adminOnly,
    validate({ params: idParamSchema, body: namedEntityBodySchema }),
    controller.update,
  );
  router.delete('/:id', ...adminOnly, validate({ params: idParamSchema }), controller.remove);
  return router;
}
