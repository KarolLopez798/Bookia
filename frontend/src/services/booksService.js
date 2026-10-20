// Catálogo público de libros: /api/books (contracts/rest-api.md § Libros)
import { apiRequest } from './apiClient.js';

export const listBooks = ({ q, genre, page } = {}) =>
  apiRequest('/books', { query: { q, genre, page } });

export const getBook = (id) => apiRequest(`/books/${encodeURIComponent(id)}`);
