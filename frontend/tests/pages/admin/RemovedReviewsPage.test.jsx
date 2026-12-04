// Reseñas eliminadas por la moderación (V3 T047; FR-026 y FR-027)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RemovedReviewsPage } from '../../../src/pages/admin/RemovedReviewsPage.jsx';
import { ApiError } from '../../../src/services/apiClient.js';
import { page } from '../../fixtures.js';

const service = vi.hoisted(() => ({ listRemovedReviews: vi.fn(), restoreReview: vi.fn() }));
vi.mock('../../../src/services/moderationService.js', () => service);

const REVIEW = {
  id: 'r1',
  author: { id: 'u1', name: 'Ana' },
  book: { id: 'b1', title: 'Aura' },
  rating: 2,
  comment: 'Texto eliminado',
  status: 'removed',
  created_at: '2026-11-20T10:00:00Z',
  removed_at: '2026-12-02T10:00:00Z',
};

function renderPage() {
  const path = '/admin/reviews/removed';
  const router = createMemoryRouter([{ path, element: <RemovedReviewsPage /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  return userEvent.setup();
}
const restoreAna = { name: 'Restaurar la reseña de Ana sobre «Aura»' };

describe('RemovedReviewsPage', () => {
  beforeEach(() => {
    service.listRemovedReviews.mockReset().mockResolvedValue(page([REVIEW]));
    service.restoreReview.mockReset().mockResolvedValue({ ...REVIEW, status: 'visible' });
  });

  it('muestra el texto y restaura tras confirmar', async () => {
    const user = renderPage();
    expect(await screen.findByText('Texto eliminado')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Aura' })).toHaveAttribute('href', '/books/b1');
    await user.click(screen.getByRole('button', restoreAna));
    service.listRemovedReviews.mockResolvedValue(page([]));
    await user.click(screen.getByRole('button', { name: 'Restaurar reseña' }));
    expect(service.restoreReview).toHaveBeenCalledWith('r1');
    expect(await screen.findByText('Reseña restaurada')).toBeInTheDocument();
    expect(await screen.findByText('No hay reseñas eliminadas')).toBeInTheDocument();
  });

  it('muestra en el diálogo por qué no se pudo', async () => {
    const message = 'La reseña ya no existe. Puede que se retirara su libro';
    service.restoreReview.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message }),
    );
    const user = renderPage();
    await user.click(await screen.findByRole('button', restoreAna));
    await user.click(screen.getByRole('button', { name: 'Restaurar reseña' }));
    expect(await screen.findByText(message)).toBeInTheDocument();
  });
});
