// Gestión de usuarios: /api/admin/users (V3, contracts/rest-api.md § Gestión de usuarios)
import { apiRequest } from './apiClient.js';

const userPath = (id) => `/admin/users/${encodeURIComponent(id)}`;

export const listUsers = ({ q, role, status, page } = {}) =>
  apiRequest('/admin/users', { query: { q, role, status, page } });

export const getDeactivationImpact = (id) => apiRequest(`${userPath(id)}/deactivationImpact`);

// El motivo es opcional; sin él se envía un cuerpo vacío
export const deactivateUser = (id, reason) =>
  apiRequest(`${userPath(id)}/deactivate`, { method: 'POST', body: reason ? { reason } : {} });

export const reactivateUser = (id) => apiRequest(`${userPath(id)}/reactivate`, { method: 'POST' });

export const grantAdmin = (id) => apiRequest(`${userPath(id)}/grantAdmin`, { method: 'POST' });

export const revokeAdmin = (id) => apiRequest(`${userPath(id)}/revokeAdmin`, { method: 'POST' });
