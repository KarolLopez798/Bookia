// Registro de acciones (FR-052 y FR-053, US8 escenario 6; T123 de V1): solo lectura, de la entrada
// más reciente a la más antigua y filtrable por tipo de objeto. Las instantáneas ya se guardaron
// sin campos sensibles (auditService.toSnapshot); las entradas no se pueden modificar ni borrar
import { AuditLog } from '../models/AuditLog.js';
import { paginate } from '../utils/pagination.js';

const toAuditEntry = (entry) => ({
  id: String(entry._id),
  action: entry.action,
  entity_type: entry.entity_type,
  entity_id: String(entry.entity_id),
  entity_label: entry.entity_label ?? '',
  // null = el sistema (por ejemplo, la caducidad de reservas); también si la cuenta ya no existe
  user: entry.user_id?._id ? { id: String(entry.user_id._id), name: entry.user_id.name } : null,
  created_at: entry.created_at,
  before: entry.before ?? null,
  after: entry.after ?? null,
});

/** GET /auditLogs */
export async function listAuditLogs(req, res) {
  const { entity_type: entityType, page, limit } = req.validated.query;
  const result = await paginate(AuditLog, entityType ? { entity_type: entityType } : {}, {
    sort: { created_at: -1, _id: -1 },
    populate: [{ path: 'user_id', select: 'name' }],
    page,
    limit,
  });
  res.json({ ...result, items: result.items.map(toAuditEntry) });
}
