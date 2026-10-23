// Bloquea las escrituras de una librería suspendida (FR-037). Va después de loadOwnStore
import { HttpError } from '../utils/httpError.js';

export function requireActiveStore(req, _res, next) {
  if (req.store?.status !== 'active') {
    throw new HttpError(403, 'STORE_SUSPENDED', 'Tu librería está suspendida');
  }
  next();
}
