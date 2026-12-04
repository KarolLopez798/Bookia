// Moderación de reseñas del administrador (contracts/rest-api.md § Reseñas y reportes, M6)
import { apiRequest } from './apiClient.js';

export const listReports = ({ status, page } = {}) =>
  apiRequest('/reviewReports', { query: { status, page } });

/** action: hide, unhide o delete. Devuelve la reseña, o null si se eliminó (204). */
export const moderateReview = (reviewId, action, note) =>
  apiRequest(`/reviews/${encodeURIComponent(reviewId)}/moderation`, {
    method: 'POST',
    body: { action, note: note || undefined },
  });

/** Reseñas eliminadas por la moderación, con removed_at (V3). */
export const listRemovedReviews = ({ page } = {}) =>
  apiRequest('/admin/reviews/removed', { query: { page } });

export const restoreReview = (reviewId) =>
  apiRequest(`/admin/reviews/${encodeURIComponent(reviewId)}/restore`, { method: 'POST' });

export const dismissReport = (reportId, note) =>
  apiRequest(`/reviewReports/${encodeURIComponent(reportId)}/dismiss`, {
    method: 'POST',
    body: { note: note || undefined },
  });
