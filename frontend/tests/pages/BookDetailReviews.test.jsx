// Ficha del libro con favorito y reseñas (M5: FR-039, FR-041 a FR-043 y FR-047)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { BookDetailPage } from '../../src/pages/BookDetailPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookDetail, page } from '../fixtures.js';

const books = vi.hoisted(() => ({ getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn() }));
const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
const favorites = vi.hoisted(() => ({ addFavorite: vi.fn(), removeFavorite: vi.fn() }));
const reviews = vi.hoisted(() => ({
  listBookReviews: vi.fn(),
  createReview: vi.fn(),
  reportReview: vi.fn(),
}));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);
vi.mock('../../src/services/authService.js', () => auth);
vi.mock('../../src/services/favoritesService.js', () => favorites);
vi.mock('../../src/services/reviewsService.js', () => reviews);

const READER = { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };
const review = (overrides = {}) => ({
  id: 'r1',
  book_id: 'b1',
  author: { id: 'u2', name: 'Luis' },
  rating: 5,
  comment: 'Una obra maestra',
  created_at: '2026-10-21T10:00:00.000Z',
  edited_at: null,
  is_current: true,
  ...overrides,
});

function renderDetail(user = READER) {
  if (user) auth.me.mockResolvedValue(user);
  else auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  const router = createMemoryRouter(
    [
      { path: '/books/:id', element: <BookDetailPage /> },
      { path: '/login', element: <p>Inicio de sesión</p> },
    ],
    { initialEntries: ['/books/b1'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

const reviewsSection = () => screen.getByRole('region', { name: /Reseñas/ });

describe('BookDetailPage: favorito y reseñas', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    books.getBook.mockResolvedValue(bookDetail({ is_favorite: true }));
    config.getConfig.mockResolvedValue({
      currency: 'MXN',
      report_reasons: [{ code: 'spam', label: 'Spam o publicidad' }],
    });
    favorites.removeFavorite.mockResolvedValue(null);
    reviews.listBookReviews.mockResolvedValue(
      page([
        review(),
        review({ id: 'r2', rating: 2, comment: 'Al principio no me gustó', is_current: false }),
        review({ id: 'r3', author: { id: 'u1', name: 'Ana' }, comment: 'La mía' }),
      ]),
    );
    reviews.createReview.mockResolvedValue(review({ id: 'r9', author: { id: 'u1', name: 'Ana' } }));
    reviews.reportReview.mockResolvedValue({ id: 'rep1', status: 'pending' });
  });

  it('muestra el favorito del lector y lo quita', async () => {
    renderDetail();
    const user = userEvent.setup();
    const favorite = await screen.findByRole('button', { name: 'Favorito' });
    expect(favorite).toHaveAttribute('aria-pressed', 'true');
    await user.click(favorite);
    expect(favorites.removeFavorite).toHaveBeenCalledWith('b1');
    expect(favorite).toHaveAttribute('aria-pressed', 'false');
  });

  it('lista las reseñas con el historial y solo deja reportar las ajenas', async () => {
    renderDetail();
    expect(await screen.findByText('Una obra maestra')).toBeInTheDocument();
    const section = reviewsSection();
    expect(within(section).getByText('(3)')).toBeInTheDocument();
    const old = screen.getByText('Al principio no me gustó').closest('li');
    expect(within(old).getByText('Historial')).toBeInTheDocument();
    expect(within(old).getByRole('img', { name: '2 de 5 estrellas' })).toBeInTheDocument();
    expect(
      within(section).getAllByRole('button', { name: /^Reportar reseña de Luis$/ }),
    ).toHaveLength(2);
    const mine = screen.getByText('La mía').closest('li');
    expect(within(mine).queryByRole('button', { name: /Reportar/ })).not.toBeInTheDocument();
    expect(
      within(mine).getByRole('link', { name: 'Editar o borrar en Mis reseñas' }),
    ).toHaveAttribute('href', '/me/reviews');
    expect(reviews.listBookReviews).toHaveBeenCalledWith('b1', { page: 1 });
  });

  it('publica una reseña, recarga la lista y actualiza la calificación de la ficha', async () => {
    renderDetail();
    const user = userEvent.setup();
    const form = await screen.findByRole('form', { name: 'Escribe una reseña' });
    books.getBook.mockResolvedValue(bookDetail({ rating_avg: 4, rating_users: 1 }));

    await user.click(within(form).getByRole('radio', { name: '4 estrellas' }));
    await user.type(within(form).getByLabelText('Comentario'), 'Muy recomendable');
    await user.click(within(form).getByRole('button', { name: 'Publicar reseña' }));

    expect(reviews.createReview).toHaveBeenCalledWith('b1', {
      rating: 4,
      comment: 'Muy recomendable',
    });
    expect(await screen.findByText('Reseña publicada')).toBeInTheDocument();
    expect(await screen.findByText(/4\.0 de 5 · 1 lector/)).toBeInTheDocument();
    expect(reviews.listBookReviews).toHaveBeenCalledTimes(2);
    // La ficha no vuelve a mostrar el estado de carga
    expect(screen.queryByText('Cargando el libro…')).not.toBeInTheDocument();
  });

  it('reporta una reseña ajena desde su diálogo', async () => {
    renderDetail();
    const user = userEvent.setup();
    await screen.findByText('Una obra maestra');
    const first = screen.getByText('Una obra maestra').closest('li');
    await user.click(within(first).getByRole('button', { name: 'Reportar reseña de Luis' }));

    const dialog = screen.getByRole('dialog', { name: 'Reportar reseña' });
    await user.click(await within(dialog).findByRole('radio', { name: 'Spam o publicidad' }));
    await user.click(within(dialog).getByRole('button', { name: 'Enviar reporte' }));

    expect(reviews.reportReview).toHaveBeenCalledWith('r1', {
      reason: 'spam',
      description: undefined,
    });
    expect(await screen.findByText(/La administración revisará tu reporte/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('un visitante ve las reseñas y la invitación a iniciar sesión, sin reportar', async () => {
    books.getBook.mockResolvedValue(bookDetail());
    renderDetail(null);
    expect(await screen.findByText('Una obra maestra')).toBeInTheDocument();
    const section = reviewsSection();
    expect(within(section).getByRole('link', { name: 'inicia sesión' })).toHaveAttribute(
      'href',
      `/login?next=${encodeURIComponent('/books/b1')}`,
    );
    expect(within(section).queryByRole('form')).not.toBeInTheDocument();
    expect(within(section).queryByRole('button', { name: /Reportar/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Favorito' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('una librería no ve el formulario ni el favorito', async () => {
    renderDetail({ ...READER, role: 'store' });
    expect(await screen.findByText('Una obra maestra')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Favorito' })).not.toBeInTheDocument();
  });

  it('sin reseñas muestra un estado vacío', async () => {
    reviews.listBookReviews.mockResolvedValue(page([]));
    renderDetail();
    expect(await screen.findByText('Todavía no hay reseñas')).toBeInTheDocument();
  });

  it('si las reseñas no cargan, permite reintentar', async () => {
    reviews.listBookReviews.mockRejectedValueOnce(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'No se pudo conectar' }),
    );
    renderDetail();
    const user = userEvent.setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Una obra maestra')).toBeInTheDocument();
  });
});
