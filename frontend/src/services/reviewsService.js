// Reseñas y reportes: /api/books/:id/reviews y /api/reviews (contracts/rest-api.md § Reseñas)
import { apiRequest } from './apiClient.js';

const bookReviewsPath = (bookId) => `/books/${encodeURIComponent(bookId)}/reviews`;
const reviewPath = (id) => `/reviews/${encodeURIComponent(id)}`;

/** Reseñas visibles de un libro, de la más reciente a la más antigua, con is_current. */
export const listBookReviews = (bookId, { page } = {}) =>
  apiRequest(bookReviewsPath(bookId), { query: { page } });

export const createReview = (bookId, { rating, comment }) =>
  apiRequest(bookReviewsPath(bookId), { method: 'POST', body: { rating, comment } });

/** Las reseñas propias (visibles y en revisión), con el libro y su estado. */
export const listMyReviews = ({ page } = {}) => apiRequest('/reviews/mine', { query: { page } });

export const updateReview = (id, changes) =>
  apiRequest(reviewPath(id), { method: 'PATCH', body: changes });

export const deleteReview = (id) => apiRequest(reviewPath(id), { method: 'DELETE' });

/** Recupera una reseña propia borrada hace menos de 30 días (V3). */
export const recoverReview = (id) => apiRequest(`${reviewPath(id)}/recover`, { method: 'POST' });

/** Reporte de una reseña ajena: {reason, description?} (FR-047). */
export const reportReview = (id, { reason, description }) =>
  apiRequest(`${reviewPath(id)}/reports`, { method: 'POST', body: { reason, description } });
