// Valida body, params y query con esquemas zod y deja el resultado en req.validated (research R5)
import { HttpError } from '../utils/httpError.js';

const PARTS = ['params', 'query', 'body'];

export function validate(schemas) {
  return function validateRequest(req, _res, next) {
    const validated = {};
    const details = [];
    for (const part of PARTS) {
      if (!schemas[part]) continue;
      // En Express 5 req.query es de solo lectura: no se modifica, se copia el resultado
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        validated[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ field: issue.path.join('.') || part, message: issue.message });
        }
      }
    }
    if (details.length > 0)
      throw new HttpError(400, 'VALIDATION_ERROR', 'Datos no válidos', details);
    req.validated = validated;
    next();
  };
}
