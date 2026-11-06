// Páginas de rankings (T090): Populares y Mejor calificados, con su cifra, la paginación y el
// estado vacío
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { PopularPage } from '../../src/pages/PopularPage.jsx';
import { TopRatedPage } from '../../src/pages/TopRatedPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { bookSummary, page } from '../fixtures.js';

const rankings = vi.hoisted(() => ({ listPopular: vi.fn(), listTopRated: vi.fn() }));
vi.mock('../../src/services/rankingsService.js', () => rankings);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);
const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);

function renderPage(element) {
  const router = createMemoryRouter([{ path: '/', element }], { initialEntries: ['/'] });
  auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe('PopularPage', () => {
  beforeEach(() => {
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
    rankings.listPopular.mockReset();
  });

  it('lista los libros en orden con su número de favoritos y pagina', async () => {
    rankings.listPopular.mockResolvedValue(
      page(
        [
          bookSummary({ id: 'b1', title: 'Rayuela', favorites_count: 3 }),
          bookSummary({ id: 'b2', title: 'Aura', favorites_count: 1 }),
        ],
        { total: 25, total_pages: 2 },
      ),
    );
    renderPage(<PopularPage />);
    const user = userEvent.setup();
    const list = await screen.findByRole('list', { name: 'Populares' });
    const items = within(list).getAllByRole('listitem');
    expect(within(items[0]).getByRole('link', { name: /Rayuela/ })).toBeInTheDocument();
    expect(within(items[0]).getByText('3 favoritos')).toBeInTheDocument();
    expect(within(items[1]).getByText('1 favorito')).toBeInTheDocument();
    expect(rankings.listPopular).toHaveBeenCalledWith({ page: 1 });

    await user.click(screen.getByRole('button', { name: /siguiente/i }));
    expect(rankings.listPopular).toHaveBeenLastCalledWith({ page: 2 });
  });

  it('sin favoritos muestra el estado vacío con el acceso al catálogo', async () => {
    rankings.listPopular.mockResolvedValue(page([]));
    renderPage(<PopularPage />);
    expect(await screen.findByText('Todavía no hay libros populares')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar el catálogo' })).toHaveAttribute(
      'href',
      '/books',
    );
  });

  it('muestra el error con la opción de reintentar', async () => {
    rankings.listPopular
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Sin red' }))
      .mockResolvedValueOnce(page([]));
    renderPage(<PopularPage />);
    const user = userEvent.setup();
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin red');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Todavía no hay libros populares')).toBeInTheDocument();
  });
});

describe('TopRatedPage', () => {
  beforeEach(() => {
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN', min_top_rated_users: 7 });
    rankings.listTopRated.mockReset();
  });

  it('muestra el promedio con un decimal y los lectores contados', async () => {
    rankings.listTopRated.mockResolvedValue(
      page([bookSummary({ title: 'Pedro Páramo', rating_avg: 4.75, rating_users: 8 })]),
    );
    renderPage(<TopRatedPage />);
    expect(await screen.findByText('4.8 de 5 · 8 lectores')).toBeInTheDocument();
    expect(
      await screen.findByText(/con reseñas de al menos 7 lectores distintos/),
    ).toBeInTheDocument();
  });

  it('el estado vacío anuncia el mínimo de lectores de la configuración', async () => {
    rankings.listTopRated.mockResolvedValue(page([]));
    renderPage(<TopRatedPage />);
    expect(
      await screen.findByText('Aparecerán cuando al menos 7 lectores hayan reseñado un libro.'),
    ).toBeInTheDocument();
  });
});
