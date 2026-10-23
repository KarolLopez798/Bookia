import { beforeEach, describe, expect, it, vi } from 'vitest';

// Servicios de M5 (favoritos y reseñas), con el cliente HTTP simulado
const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/apiClient.js', () => ({ apiRequest }));

const favoritesService = await import('../../src/services/favoritesService.js');
const reviewsService = await import('../../src/services/reviewsService.js');

describe('servicios de favoritos y reseñas (M5)', () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it('favoritesService usa /favorites sin ningún id de usuario', async () => {
    await favoritesService.listFavorites({ page: 2 });
    await favoritesService.addFavorite('b1');
    await favoritesService.removeFavorite('b/1');
    expect(apiRequest.mock.calls).toEqual([
      ['/favorites', { query: { page: 2 } }],
      ['/favorites/b1', { method: 'PUT' }],
      ['/favorites/b%2F1', { method: 'DELETE' }],
    ]);
  });

  it('reviewsService cubre la ficha, las reseñas propias y los reportes', async () => {
    await reviewsService.listBookReviews('b1', { page: 3 });
    await reviewsService.createReview('b1', { rating: 4, comment: 'Bien', extra: 'x' });
    await reviewsService.listMyReviews();
    await reviewsService.updateReview('r1', { rating: 5 });
    await reviewsService.deleteReview('r1');
    await reviewsService.reportReview('r1', { reason: 'other', description: 'Motivo' });
    expect(apiRequest.mock.calls).toEqual([
      ['/books/b1/reviews', { query: { page: 3 } }],
      ['/books/b1/reviews', { method: 'POST', body: { rating: 4, comment: 'Bien' } }],
      ['/reviews/mine', { query: { page: undefined } }],
      ['/reviews/r1', { method: 'PATCH', body: { rating: 5 } }],
      ['/reviews/r1', { method: 'DELETE' }],
      ['/reviews/r1/reports', { method: 'POST', body: { reason: 'other', description: 'Motivo' } }],
    ]);
  });
});
