import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MyReviewsPage } from '../../src/pages/MyReviewsPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { page } from '../fixtures.js';

const reviews = vi.hoisted(() => ({
  listMyReviews: vi.fn(),
  updateReview: vi.fn(),
  deleteReview: vi.fn(),
  recoverReview: vi.fn(),
}));
vi.mock('../../src/services/reviewsService.js', () => reviews);

const myReview = (overrides = {}) => ({
  id: 'r1',
  book_id: 'b1',
  book: { id: 'b1', title: 'Aura' },
  author: { id: 'u1', name: 'Ana' },
  rating: 4,
  comment: 'Me gustó mucho',
  created_at: '2026-10-20T10:00:00.000Z',
  edited_at: null,
  is_current: true,
  status: 'visible',
  ...overrides,
});

function renderPage() {
  const router = createMemoryRouter(
    [
      { path: '/me/reviews', element: <MyReviewsPage /> },
      { path: '/books', element: <p>Catálogo</p> },
    ],
    { initialEntries: ['/me/reviews'] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

const itemOf = (text) => screen.getByText(text).closest('li');

describe('MyReviewsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    reviews.listMyReviews.mockResolvedValue(
      page([
        myReview(),
        myReview({
          id: 'r2',
          comment: 'Primera impresión',
          rating: 2,
          is_current: false,
          edited_at: '2026-10-21T10:00:00.000Z',
        }),
        myReview({
          id: 'r3',
          book: { id: 'b2', title: 'Zorba' },
          comment: 'Reportada',
          status: 'hidden',
          is_current: false,
        }),
      ]),
    );
    reviews.updateReview.mockResolvedValue(myReview({ rating: 5 }));
    reviews.deleteReview.mockResolvedValue(null);
  });

  it('lista sus reseñas con el libro, el historial y las que están en revisión', async () => {
    renderPage();
    expect(await screen.findByText('Me gustó mucho')).toBeInTheDocument();
    const current = itemOf('Me gustó mucho');
    expect(within(current).getByRole('link', { name: 'Aura' })).toHaveAttribute(
      'href',
      '/books/b1',
    );
    expect(within(current).getByRole('img', { name: '4 de 5 estrellas' })).toBeInTheDocument();
    expect(within(current).queryByText('Historial')).not.toBeInTheDocument();

    const old = itemOf('Primera impresión');
    expect(within(old).getByText('Historial')).toBeInTheDocument();
    expect(within(old).getByText('(editada)')).toBeInTheDocument();

    const hidden = itemOf('Reportada');
    expect(within(hidden).getByText('En revisión')).toBeInTheDocument();
    expect(within(hidden).getByText(/no se muestra en la ficha/)).toBeInTheDocument();
  });

  it('edita una reseña en línea y recarga la lista', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Me gustó mucho');
    await user.click(within(itemOf('Me gustó mucho')).getByRole('button', { name: 'Editar' }));

    const form = screen.getByRole('form', { name: 'Editar tu reseña de «Aura»' });
    expect(within(form).getByRole('radio', { name: '4 estrellas' })).toBeChecked();
    await user.click(within(form).getByRole('radio', { name: '5 estrellas' }));
    await user.click(within(form).getByRole('button', { name: 'Guardar cambios' }));

    expect(reviews.updateReview).toHaveBeenCalledWith('r1', {
      rating: 5,
      comment: 'Me gustó mucho',
    });
    expect(await screen.findByText('Reseña actualizada')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(reviews.listMyReviews).toHaveBeenCalledTimes(2);
  });

  it('borra una reseña tras confirmarlo', async () => {
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Me gustó mucho');
    await user.click(within(itemOf('Me gustó mucho')).getByRole('button', { name: 'Borrar' }));

    const dialog = screen.getByRole('dialog', { name: '¿Borrar esta reseña?' });
    expect(within(dialog).getByText(/recuperarla desde esta página/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Borrar reseña' }));

    expect(reviews.deleteReview).toHaveBeenCalledWith('r1');
    expect(await screen.findByText('Reseña borrada')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('una borrada solo se puede recuperar, hasta su fecha límite (V3)', async () => {
    reviews.listMyReviews.mockResolvedValue(
      page([myReview({ status: 'deleted', recoverable_until: '2026-12-30T10:00:00.000Z' })]),
    );
    reviews.recoverReview.mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'RECOVERY_EXPIRED', message: 'Ya pasaron los 30 días' }),
    );
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByText('Borrada')).toBeInTheDocument();
    expect(screen.getByText(/Puedes recuperarla hasta el .*30/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();

    const recover = { name: 'Recuperar tu reseña de «Aura»' };
    await user.click(screen.getByRole('button', recover));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya pasaron los 30 días');
    reviews.listMyReviews.mockResolvedValue(page([myReview()]));
    await user.click(screen.getByRole('button', recover));
    expect(await screen.findByText('Reseña recuperada')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Editar' })).toBeInTheDocument();
  });

  it('si el borrado falla, lo dice dentro del diálogo', async () => {
    reviews.deleteReview.mockRejectedValue(
      new ApiError({ status: 404, code: 'NOT_FOUND', message: 'Reseña no encontrada' }),
    );
    renderPage();
    const user = userEvent.setup();
    await screen.findByText('Me gustó mucho');
    await user.click(within(itemOf('Me gustó mucho')).getByRole('button', { name: 'Borrar' }));
    await user.click(screen.getByRole('button', { name: 'Borrar reseña' }));

    expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent(
      'Reseña no encontrada',
    );
  });

  it('sin reseñas sugiere explorar el catálogo', async () => {
    reviews.listMyReviews.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('Todavía no has publicado reseñas')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar el catálogo' })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('muestra el error de carga con la opción de reintentar', async () => {
    reviews.listMyReviews.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'No se pudo conectar' }),
    );
    renderPage();
    const user = userEvent.setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Me gustó mucho')).toBeInTheDocument();
  });
});
