// Autores: /api/authors (lectura pública, alta solo admin; FR-013a y FR-013b)
import { apiRequest } from './apiClient.js';

export const listAuthors = ({ q, page } = {}) => apiRequest('/authors', { query: { q, page } });

export const createAuthor = (name) => apiRequest('/authors', { method: 'POST', body: { name } });
