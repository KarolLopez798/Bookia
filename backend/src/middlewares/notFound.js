// Ruta inexistente bajo la API
import { HttpError } from '../utils/httpError.js';

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'NOT_FOUND', 'Ruta no encontrada'));
}
