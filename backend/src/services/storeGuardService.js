// Comprueba la librería de la sesión dentro de la transacción de cada escritura de /myStore
// (correcciones B1 y B3 de la revisión de seguridad de M3). loadOwnStore y requireActiveStore
// leen la tienda antes de la transacción: una suspensión o una retirada que se confirme después
// podría dejar una oferta huérfana o una escritura aceptada con la tienda ya suspendida (FR-037)
import { Store } from '../models/Store.js';
import { HttpError } from '../utils/httpError.js';

const suspended = () => new HttpError(403, 'STORE_SUSPENDED', 'Tu librería está suspendida');
const noStore = () =>
  new HttpError(403, 'NO_STORE', 'Tu cuenta no tiene un establecimiento asociado');

/** 403 STORE_SUSPENDED si la tienda sigue siendo de la cuenta, o 403 NO_STORE si ya no existe. */
async function storeError(storeId, ownerId, session) {
  const exists = await Store.exists({ _id: storeId, owner_user_id: ownerId }).session(session);
  return exists ? suspended() : noStore();
}

/**
 * «Bloquea» la tienda activa con una escritura condicional: la suspensión y la retirada escriben
 * el mismo documento, así que una de las dos transacciones aborta y withTransaction la reintenta
 * con el estado nuevo.
 */
export async function lockActiveOwnStore(storeId, ownerId, session) {
  const result = await Store.updateOne(
    { _id: storeId, owner_user_id: ownerId, status: 'active' },
    { $set: { updated_at: new Date() } },
    { session },
  );
  if (result.matchedCount === 0) throw await storeError(storeId, ownerId, session);
}

/** Vuelve a leer la tienda activa dentro de la transacción para modificarla (B3). */
export async function findActiveOwnStore(storeId, ownerId, session) {
  const store = await Store.findOne({
    _id: storeId,
    owner_user_id: ownerId,
    status: 'active',
  }).session(session);
  if (!store) throw await storeError(storeId, ownerId, session);
  return store;
}
