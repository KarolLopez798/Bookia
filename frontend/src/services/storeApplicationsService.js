// Solicitudes de cuenta de librería: /api/storeApplications (contracts/rest-api.md § Solicitudes)
import { apiRequest } from './apiClient.js';

const applicationPath = (id) => `/storeApplications/${encodeURIComponent(id)}`;

export const createApplication = (input) =>
  apiRequest('/storeApplications', { method: 'POST', body: input });

export const listMyApplications = () => apiRequest('/storeApplications/mine');

export const listApplications = ({ status, page } = {}) =>
  apiRequest('/storeApplications', { query: { status, page } });

export const approveApplication = (id) =>
  apiRequest(`${applicationPath(id)}/approve`, { method: 'POST' });

export const rejectApplication = (id, reason) =>
  apiRequest(`${applicationPath(id)}/reject`, { method: 'POST', body: { reason } });
