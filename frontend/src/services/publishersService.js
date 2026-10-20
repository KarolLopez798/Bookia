// Editoriales: /api/publishers (lectura pública, alta solo admin; FR-013a y FR-013b)
import { apiRequest } from './apiClient.js';

export const listPublishers = ({ q, page } = {}) =>
  apiRequest('/publishers', { query: { q, page } });

export const createPublisher = (name) =>
  apiRequest('/publishers', { method: 'POST', body: { name } });
