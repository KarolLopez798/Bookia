// Libros: /api/books (specs/002-bookia-v2/contracts/rest-api.md § Catálogo)
import { apiRequest } from './apiClient.js';

const bookPath = (id) => `/books/${encodeURIComponent(id)}`;

/** Catálogo: q, genre, author_id, available, min_price, max_price, sort, page y limit. */
export const listBooks = (params = {}) => apiRequest('/books', { query: params });

export const getBook = (id) => apiRequest(bookPath(id));

/** Posibles duplicados antes del alta: {isbn?, title, author_names?} (FR-016). */
export const getDuplicates = ({ isbn, title, authorNames = [] }) =>
  apiRequest('/books/duplicates', {
    query: { isbn, title, author_names: authorNames.join(', ') || undefined },
  });

export const createBook = (input) => apiRequest('/books', { method: 'POST', body: input });

export const updateBook = (id, changes) =>
  apiRequest(bookPath(id), { method: 'PATCH', body: changes });

export const getBookDeletionImpact = (id) => apiRequest(`${bookPath(id)}/deletionImpact`);

export const deleteBook = (id) => apiRequest(bookPath(id), { method: 'DELETE' });
