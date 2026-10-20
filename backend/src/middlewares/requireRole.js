// Control de acceso por rol (RBAC). Debe ir siempre después de authenticate
import { HttpError } from '../utils/httpError.js';

export function requireRole(...roles) {
  return function checkRole(req, _res, next) {
    if (!req.user) throw new HttpError(401, 'UNAUTHENTICATED', 'Inicia sesión para continuar');
    if (!roles.includes(req.user.role)) {
      throw new HttpError(403, 'FORBIDDEN', 'No tienes permiso para realizar esta acción');
    }
    next();
  };
}
