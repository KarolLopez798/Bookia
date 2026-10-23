// Favoritos del lector: /api/favorites (specs/002-bookia-v2/contracts/rest-api.md § Favoritos)
import { apiRequest } from './apiClient.js';

const favoritePath = (bookId) => `/favorites/${encodeURIComponent(bookId)}`;

/** Página de BookSummary, del favorito más reciente al más antiguo. */
export const listFavorites = ({ page } = {}) => apiRequest('/favorites', { query: { page } });

/** Idempotente: marcar dos veces deja un solo favorito. */
export const addFavorite = (bookId) => apiRequest(favoritePath(bookId), { method: 'PUT' });

export const removeFavorite = (bookId) => apiRequest(favoritePath(bookId), { method: 'DELETE' });
