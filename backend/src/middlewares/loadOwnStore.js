// Resuelve la librería de la sesión (research V2-R1). Va después de authenticate y
// requireRole('store'): las rutas de librería nunca aceptan un store_id del cliente
import { Store } from '../models/Store.js';
import { identifyStore } from '../security/requestContext.js';
import { HttpError } from '../utils/httpError.js';

export async function loadOwnStore(req, _res, next) {
  const store = await Store.findOne({ owner_user_id: req.user._id });
  if (!store) {
    throw new HttpError(403, 'NO_STORE', 'Tu cuenta no tiene un establecimiento asociado');
  }
  req.store = store;
  identifyStore(store);
  next();
}

/** Aplica el middleware solo a las cuentas de librería (rutas compartidas con el administrador). */
export function forStoreRole(middleware) {
  return function forStoreRoleOnly(req, res, next) {
    if (req.user?.role !== 'store') return next();
    return middleware(req, res, next);
  };
}
