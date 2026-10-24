// Rankings públicos: /api/rankings (contracts/rest-api.md § Rankings)
import { apiRequest } from './apiClient.js';

export const listPopular = ({ page, limit } = {}) =>
  apiRequest('/rankings/popular', { query: { page, limit } });

export const listTopRated = ({ page, limit } = {}) =>
  apiRequest('/rankings/topRated', { query: { page, limit } });
