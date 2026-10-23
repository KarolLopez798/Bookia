// Reseñas de un libro (ficha) y reseñas propias del lector («Mis reseñas»), paginadas
import { useCallback } from 'react';
import { listBookReviews, listMyReviews } from '../services/reviewsService.js';
import { usePagedResource } from './usePagedResource.js';

/** Reseñas visibles de un libro, de la más reciente a la más antigua, con is_current. */
export function useBookReviews(bookId) {
  const fetchPage = useCallback(({ page }) => listBookReviews(bookId, { page }), [bookId]);
  return usePagedResource(fetchPage);
}

/** Reseñas del lector de la sesión, visibles y en revisión. */
export function useMyReviews() {
  return usePagedResource(listMyReviews);
}
