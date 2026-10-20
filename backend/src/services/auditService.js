// Escritura de la auditoría dentro de la misma transacción que la operación (research R11)
import { AuditLog } from '../models/AuditLog.js';

const HIDDEN_FIELDS = ['password_hash', '__v'];

/** Convierte un documento en una instantánea plana sin campos internos ni sensibles. */
export function toSnapshot(value) {
  if (!value) return null;
  const plain = typeof value.toObject === 'function' ? value.toObject({ depopulate: true }) : value;
  const snapshot = { ...plain };
  for (const key of Object.keys(snapshot)) {
    if (HIDDEN_FIELDS.includes(key) || key.endsWith('_search')) delete snapshot[key];
  }
  return snapshot;
}

export async function record(
  { userId, action, entityType, entityId, entityLabel, before = null, after = null },
  session,
) {
  const [entry] = await AuditLog.create(
    [
      {
        user_id: userId ?? null,
        action,
        entity_type: entityType,
        entity_id: entityId,
        entity_label: entityLabel ?? '',
        before: toSnapshot(before),
        after: toSnapshot(after),
      },
    ],
    { session },
  );
  return entry;
}
