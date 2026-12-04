// Panel de administración, sección Reseñas y sección Populares (T090; FR-051, US8 escenarios 4
// y 5)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboardPage } from '../../../src/pages/admin/AdminDashboardPage.jsx';
import { AdminPopularPage } from '../../../src/pages/admin/AdminPopularPage.jsx';
import { ReviewStatsPage } from '../../../src/pages/admin/ReviewStatsPage.jsx';
import { bookSummary, page } from '../../fixtures.js';

const applications = vi.hoisted(() => ({ listApplications: vi.fn() }));
vi.mock('../../../src/services/storeApplicationsService.js', () => applications);
const moderation = vi.hoisted(() => ({ listReports: vi.fn() }));
vi.mock('../../../src/services/moderationService.js', () => moderation);
const prices = vi.hoisted(() => ({ listPriceReviews: vi.fn() }));
vi.mock('../../../src/services/priceReviewsService.js', () => prices);
const stats = vi.hoisted(() => ({ getReviewStats: vi.fn() }));
vi.mock('../../../src/services/adminStatsService.js', () => stats);
const reviews = vi.hoisted(() => ({ listBookReviews: vi.fn() }));
vi.mock('../../../src/services/reviewsService.js', () => reviews);
const rankings = vi.hoisted(() => ({ listPopular: vi.fn() }));
vi.mock('../../../src/services/rankingsService.js', () => rankings);

function renderAt(path, element) {
  const router = createMemoryRouter([{ path, element }], { initialEntries: [path] });
  render(<RouterProvider router={router} />);
}

describe('AdminDashboardPage', () => {
  beforeEach(() => {
    applications.listApplications.mockReset().mockResolvedValue(page([], { total: 2 }));
    moderation.listReports.mockReset().mockResolvedValue(page([], { total: 1 }));
    prices.listPriceReviews.mockReset().mockRejectedValue(new Error('Sin red'));
  });

  it('muestra los pendientes de cada cola y los accesos a todas las secciones', async () => {
    renderAt('/admin', <AdminDashboardPage />);
    const card = (name) => screen.getByRole('link', { name: new RegExp(`^${name}`) });
    expect(await within(card('Solicitudes')).findByText('2 pendientes')).toBeInTheDocument();
    expect(await within(card('Reportes')).findByText('1 pendiente')).toBeInTheDocument();
    expect(
      await within(card('Precios')).findByText('Pendientes: no disponible'),
    ).toBeInTheDocument();
    for (const [name, href] of [
      ['Reseñas ?Promedio', '/admin/reviews'],
      ['Reseñas eliminadas', '/admin/reviews/removed'],
      ['Populares', '/admin/popular'],
      ['Registro de acciones', '/admin/audit'],
      ['Libros', '/admin/books'],
      ['Librerías', '/admin/stores'],
    ]) {
      expect(card(name)).toHaveAttribute('href', href);
    }
    expect(moderation.listReports).toHaveBeenCalledWith({ status: 'pending' });
  });
});

describe('ReviewStatsPage', () => {
  beforeEach(() => {
    stats.getReviewStats.mockReset().mockResolvedValue(
      page([
        {
          book: bookSummary({ id: 'b1', title: 'Aura' }),
          rating_avg: 3.25,
          rating_users: 4,
          reviews_count: 6,
        },
      ]),
    );
    reviews.listBookReviews.mockReset().mockResolvedValue(
      page([
        {
          id: 'r1',
          book_id: 'b1',
          author: { id: 'u1', name: 'Ana' },
          rating: 4,
          comment: 'Muy buena',
          created_at: '2026-10-20T10:00:00Z',
          edited_at: null,
          is_current: false,
        },
      ]),
    );
  });

  it('muestra por libro el promedio, los lectores y el total, y cambia el orden', async () => {
    renderAt('/admin/reviews', <ReviewStatsPage />);
    const user = userEvent.setup();
    expect(await screen.findByText('3.3 de 5')).toBeInTheDocument();
    expect(screen.getByText('4 lectores')).toBeInTheDocument();
    expect(screen.getByText('6')).toBeInTheDocument();
    expect(stats.getReviewStats).toHaveBeenCalledWith({ q: undefined, sort: 'reviews', page: 1 });
    await user.selectOptions(screen.getByLabelText('Ordenar por'), 'rating');
    expect(stats.getReviewStats).toHaveBeenLastCalledWith({
      q: undefined,
      sort: 'rating',
      page: 1,
    });
  });

  it('despliega los comentarios del libro al abrir la fila', async () => {
    renderAt('/admin/reviews', <ReviewStatsPage />);
    const user = userEvent.setup();
    const toggle = await screen.findByRole('button', { name: 'Ver comentarios de «Aura»' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(await screen.findByText('Muy buena')).toBeInTheDocument();
    expect(screen.getByText('· Historial')).toBeInTheDocument();
    expect(reviews.listBookReviews).toHaveBeenCalledWith('b1', { page: 1 });
    await user.click(screen.getByRole('button', { name: 'Ocultar comentarios' }));
    expect(screen.queryByText('Muy buena')).not.toBeInTheDocument();
  });
});

describe('AdminPopularPage', () => {
  it('lista los libros con su posición y su número de favoritos', async () => {
    rankings.listPopular
      .mockReset()
      .mockResolvedValue(
        page([
          bookSummary({ id: 'b1', title: 'Rayuela', favorites_count: 9 }),
          bookSummary({ id: 'b2', title: 'Aura', favorites_count: 4 }),
        ]),
      );
    renderAt('/admin/popular', <AdminPopularPage />);
    const table = await screen.findByRole('table', { name: 'Libros por número de favoritos' });
    const rows = within(table).getAllByRole('row');
    expect(within(rows[1]).getByText('1')).toBeInTheDocument();
    expect(within(rows[1]).getByText('Rayuela')).toBeInTheDocument();
    expect(within(rows[1]).getByText('9')).toBeInTheDocument();
    expect(within(rows[2]).getByText('2')).toBeInTheDocument();
  });
});
