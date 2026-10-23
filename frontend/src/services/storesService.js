// Administración de librerías: /api/stores (contracts/rest-api.md § Administración de librerías).
// En V2 el administrador no crea ni edita tiendas ni su inventario
import { apiRequest } from './apiClient.js';

const storePath = (id) => `/stores/${encodeURIComponent(id)}`;

export const listStores = ({ page, status, owner } = {}) =>
  apiRequest('/stores', { query: { page, status, owner } });

export const getStore = (id) => apiRequest(storePath(id));

export const assignStoreOwner = (id, userId) =>
  apiRequest(`${storePath(id)}/assignOwner`, { method: 'POST', body: { user_id: userId } });

export const getStoreDeletionImpact = (id) => apiRequest(`${storePath(id)}/deletionImpact`);

// Suspender exige un motivo (FR-036); activar no lleva cuerpo
export const suspendStore = (id, reason) =>
  apiRequest(`${storePath(id)}/suspend`, { method: 'POST', body: { reason } });

export const activateStore = (id) => apiRequest(`${storePath(id)}/activate`, { method: 'POST' });

export const deleteStore = (id) => apiRequest(storePath(id), { method: 'DELETE' });
