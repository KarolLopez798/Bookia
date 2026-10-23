// Datos de la librería de la sesión (FR-023). req.store lo resuelve loadOwnStore
import { record } from '../services/auditService.js';
import { runInTransaction } from '../services/transaction.js';
import { toMyStore } from '../utils/serializers.js';

export function getMyStore(req, res) {
  res.json(toMyStore(req.store));
}

export async function updateMyStore(req, res) {
  const store = await runInTransaction(async (session) => {
    const current = req.store;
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
