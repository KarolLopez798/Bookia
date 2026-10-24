// Sección Reseñas del panel: /api/admin/reviewStats (contracts/rest-api.md § Paneles y registro)
import { apiRequest } from './apiClient.js';

/** sort: reviews (por defecto), rating o title. */
export const getReviewStats = ({ q, sort, page } = {}) =>
  apiRequest('/admin/reviewStats', { query: { q, sort, page } });
