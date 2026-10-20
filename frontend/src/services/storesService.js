// Establecimientos e inventario: /api/stores (contracts/rest-api.md § Puntos de venta, solo admin)
import { apiRequest } from './apiClient.js';

const storePath = (id) => `/stores/${encodeURIComponent(id)}`;
const storeBookPath = (storeId, bookId) =>
  `${storePath(storeId)}/books/${encodeURIComponent(bookId)}`;

export const listStores = ({ page } = {}) => apiRequest('/stores', { query: { page } });

export const getStore = (id) => apiRequest(storePath(id));

export const createStore = (input) => apiRequest('/stores', { method: 'POST', body: input });

export const updateStore = (id, changes) =>
  apiRequest(storePath(id), { method: 'PATCH', body: changes });

export const getStoreDeletionImpact = (id) => apiRequest(`${storePath(id)}/deletionImpact`);

export const deleteStore = (id) => apiRequest(storePath(id), { method: 'DELETE' });

export const listStoreBooks = (storeId, { page } = {}) =>
  apiRequest(`${storePath(storeId)}/books`, { query: { page } });

export const addStoreBook = (storeId, input) =>
  apiRequest(`${storePath(storeId)}/books`, { method: 'POST', body: input });

export const updateStoreBook = (storeId, bookId, changes) =>
  apiRequest(storeBookPath(storeId, bookId), { method: 'PATCH', body: changes });

export const removeStoreBook = (storeId, bookId) =>
  apiRequest(storeBookPath(storeId, bookId), { method: 'DELETE' });
