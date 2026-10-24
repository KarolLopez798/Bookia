// Revisión de precios altos de las librerías: /api/priceReviews (contracts/rest-api.md, T111)
import { apiRequest } from './apiClient.js';

const reviewPath = (id) => `/priceReviews/${encodeURIComponent(id)}`;

export const listPriceReviews = ({ status, page } = {}) =>
  apiRequest('/priceReviews', { query: { status, page } });

export const approvePriceReview = (id) =>
  apiRequest(`${reviewPath(id)}/approve`, { method: 'POST' });

export const rejectPriceReview = (id, reason) =>
  apiRequest(`${reviewPath(id)}/reject`, { method: 'POST', body: { reason } });
