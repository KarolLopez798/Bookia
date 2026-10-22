// Escritura de la auditoría dentro de la misma transacción que la operación (research R11)
import { AuditLog } from '../models/AuditLog.js';

const HIDDEN_FIELDS = ['password_hash', 'token_version', '__v'];

/**
 * Convierte un documento en una instantánea plana sin campos internos ni sensibles.
 * `extraHidden` permite ocultar más campos (por ejemplo, el texto de una reseña eliminada).
 */
export function toSnapshot(value, extraHidden = []) {
  if (!value) return null;
  const plain = typeof value.toObject === 'function' ? value.toObject({ depopulate: true }) : value;
  const snapshot = { ...plain };
  for (const key of Object.keys(snapshot)) {
    if (HIDDEN_FIELDS.includes(key) || extraHidden.includes(key) || key.endsWith('_search')) {
      delete snapshot[key];
    }
  }
  return snapshot;
}

export async function record(
  { userId, action, entityType, entityId, entityLabel, before = null, after = null },
  session,
) {
  // Una eliminación permanente de reseña no conserva su texto (FR-050)
  const extraHidden = action === 'delete_permanent' ? ['comment'] : [];
  const [entry] = await AuditLog.create(
    [
      {
        user_id: userId ?? null,
        action,
        entity_type: entityType,
        entity_id: entityId,
        entity_label: entityLabel ?? '',
        before: toSnapshot(before, extraHidden),
        after: toSnapshot(after, extraHidden),
      },
    ],
    { session },
  );
  return entry;
}
