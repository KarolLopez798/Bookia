// Registro de acciones: /api/auditLogs, solo lectura (contracts/rest-api.md § Paneles y registro)
import { apiRequest } from './apiClient.js';

export const listAuditLogs = ({ entityType, page } = {}) =>
  apiRequest('/auditLogs', { query: { entity_type: entityType || undefined, page } });
