// La librería de la sesión y su inventario: /api/myStore (contracts/rest-api.md § Mi librería)
import { apiRequest } from './apiClient.js';

const bookPath = (bookId) => `/myStore/books/${encodeURIComponent(bookId)}`;

export const getMyStore = () => apiRequest('/myStore');

export const updateMyStore = (changes) =>
  apiRequest('/myStore', { method: 'PATCH', body: changes });

export const listMyBooks = ({ q, page } = {}) =>
  apiRequest('/myStore/books', { query: { q, page } });

export const addMyBook = (input) => apiRequest('/myStore/books', { method: 'POST', body: input });

export const updateMyBook = (bookId, changes) =>
  apiRequest(bookPath(bookId), { method: 'PATCH', body: changes });

export const removeMyBook = (bookId) => apiRequest(bookPath(bookId), { method: 'DELETE' });
