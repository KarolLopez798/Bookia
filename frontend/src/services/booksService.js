// Libros: /api/books (contracts/rest-api.md § Libros). Lectura pública, escritura solo admin
import { apiRequest } from './apiClient.js';

const bookPath = (id) => `/books/${encodeURIComponent(id)}`;

export const listBooks = ({ q, genre, page } = {}) =>
  apiRequest('/books', { query: { q, genre, page } });

export const getBook = (id) => apiRequest(bookPath(id));

export const createBook = (input) => apiRequest('/books', { method: 'POST', body: input });

export const updateBook = (id, changes) =>
  apiRequest(bookPath(id), { method: 'PATCH', body: changes });

export const getBookDeletionImpact = (id) => apiRequest(`${bookPath(id)}/deletionImpact`);

export const deleteBook = (id) => apiRequest(bookPath(id), { method: 'DELETE' });
