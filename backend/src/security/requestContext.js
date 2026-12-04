// Quién hace cada petición, disponible en cualquier punto del código sin pasarlo a mano (V3, FR-035
// y FR-036; research V3-R11). Lo usa ownerPolicy.js para limitar cada operación a su dueño
import { AsyncLocalStorage } from 'node:async_hooks';

const storage = new AsyncLocalStorage();
const SYSTEM = Object.freeze({ role: 'system' });

/** Abre el contexto de una petición: anónima hasta que authenticate diga lo contrario. */
export function openRequestContext(_req, _res, next) {
  storage.run({ role: 'anonymous', userId: null, storeId: null }, next);
}

/** Da a la petición la identidad de la cuenta con sesión. */
export function identifyUser(user) {
  const context = storage.getStore();
  if (!context || context === SYSTEM) return;
  Object.assign(context, { role: user.role, userId: user._id });
}

/** Añade la librería de la cuenta. */
export function identifyStore(store) {
  const context = storage.getStore();
  if (!context || context === SYSTEM) return;
  context.storeId = store._id;
}

/** Fuera de una petición (trabajos, scripts y siembra) actúa el sistema. */
export const currentIdentity = () => storage.getStore() ?? SYSTEM;

/**
 * Ejecuta una operación que necesita datos de varios dueños. El motivo la identifica en la lista
 * aprobada de tests/unit/security/requestContext.test.js: añadir una exige revisarla.
 */
export function runAsSystem(_reason, fn) {
  // await dentro del contexto: una consulta de Mongoose no se ejecuta hasta que se espera
  return storage.run(SYSTEM, async () => await fn());
}

/** La misma función, siempre como sistema. */
export const asSystem =
  (reason, fn) =>
  (...args) =>
    runAsSystem(reason, () => fn(...args));
