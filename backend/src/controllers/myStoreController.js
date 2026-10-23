// Datos de la librería de la sesión (FR-023). req.store lo resuelve loadOwnStore
import { record } from '../services/auditService.js';
import { findActiveOwnStore } from '../services/storeGuardService.js';
import { runInTransaction } from '../services/transaction.js';
import { toMyStore } from '../utils/serializers.js';

export function getMyStore(req, res) {
  res.json(toMyStore(req.store));
}

export async function updateMyStore(req, res) {
  const store = await runInTransaction(async (session) => {
    // B3: se relee dentro de la transacción. Así `before` es correcto aunque withTransaction
    // reintente, y una tienda suspendida o retirada a la vez responde 403 en lugar de 500
    const current = await findActiveOwnStore(req.store._id, req.user._id, session);
    const before = current.toObject();
    current.set(req.validated.body);
    await current.save({ session });
    await record(
      {
        userId: req.user._id,
        action: 'update',
        entityType: 'store',
        entityId: current._id,
        entityLabel: current.name,
        before,
        after: current,
      },
      session,
    );
    return current;
  });
  res.json(toMyStore(store));
}
