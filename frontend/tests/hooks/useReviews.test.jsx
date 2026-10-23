import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBookReviews, useMyReviews } from '../../src/hooks/useReviews.js';
import { page } from '../fixtures.js';

const reviews = vi.hoisted(() => ({ listBookReviews: vi.fn(), listMyReviews: vi.fn() }));
vi.mock('../../src/services/reviewsService.js', () => reviews);

const review = { id: 'r1', rating: 4, comment: 'Bien', is_current: true };

describe('useBookReviews', () => {
  beforeEach(() => {
    reviews.listBookReviews.mockReset().mockResolvedValue(page([review]));
  });

  it('pide las reseñas del libro por páginas y recarga a demanda', async () => {
    const { result } = renderHook(() => useBookReviews('b1'));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(reviews.listBookReviews).toHaveBeenCalledWith('b1', { page: 1 });
    expect(result.current.data.items).toEqual([review]);

    act(() => result.current.reload());
    await waitFor(() => expect(reviews.listBookReviews).toHaveBeenCalledTimes(2));
  });

  it('vuelve a pedirlas si cambia el libro', async () => {
    const { result, rerender } = renderHook(({ id }) => useBookReviews(id), {
      initialProps: { id: 'b1' },
    });
    await waitFor(() => expect(result.current.loading).toBe(false));
    rerender({ id: 'b2' });
    await waitFor(() =>
      expect(reviews.listBookReviews).toHaveBeenLastCalledWith('b2', { page: 1 }),
    );
  });
});

describe('useMyReviews', () => {
  it('pide las reseñas propias', async () => {
    reviews.listMyReviews.mockReset().mockResolvedValue(page([]));
    const { result } = renderHook(() => useMyReviews());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(reviews.listMyReviews).toHaveBeenCalledWith({ page: 1 });
    expect(result.current.data.total).toBe(0);
  });
});
