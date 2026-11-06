import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { HomePage } from '../../src/pages/HomePage.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { ENSAYO, NOVELA, bookSummary, page } from '../fixtures.js';

const books = vi.hoisted(() => ({ listBooks: vi.fn(), getBook: vi.fn() }));
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/booksService.js', () => books);
vi.mock('../../src/services/configService.js', () => config);
const rankings = vi.hoisted(() => ({ listPopular: vi.fn(), listTopRated: vi.fn() }));
vi.mock('../../src/services/rankingsService.js', () => rankings);
// Sin sesión: las tarjetas muestran el favorito del visitante (M5)
const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);

function renderHome() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/books', element: <p>Catálogo</p> },
    ],
    { initialEntries: ['/'] },
  );
  auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

const section = (name) => screen.getByRole('region', { name });

describe('HomePage', () => {
  beforeEach(() => {
    books.listBooks.mockReset().mockResolvedValue(page([bookSummary()]));
    config.getConfig.mockReset().mockResolvedValue({ currency: 'MXN' });
    config.listGenres.mockReset().mockResolvedValue([ENSAYO, NOVELA]);
    rankings.listPopular.mockReset().mockResolvedValue(page([]));
    rankings.listTopRated.mockReset().mockResolvedValue(page([]));
  });

  it('muestra la búsqueda, las categorías y las tres secciones', async () => {
    renderHome();

    expect(await screen.findByRole('option', { name: 'Novela' })).toBeInTheDocument();
    expect(screen.getByLabelText('Buscar por título o autor')).toBeInTheDocument();
    expect(
      await within(section('Novedades')).findByRole('link', { name: /Cien años de soledad/ }),
    ).toBeInTheDocument();
    expect(books.listBooks).toHaveBeenCalledWith({ sort: 'newest', limit: 6 });
    // Rankings vacíos: estados vacíos con una acción sugerida y sin «Ver todos»
    expect(
      await within(section('Mejor calificados')).findByText(
        'Todavía no hay libros mejor calificados',
      ),
    ).toBeInTheDocument();
    expect(within(section('Populares')).queryByRole('link', { name: 'Ver todos' })).toBeNull();
    expect(
      within(section('Populares')).getByRole('link', { name: 'Explorar el catálogo' }),
    ).toHaveAttribute('href', '/books');
  });

  it('muestra los rankings con su cifra y enlaza con cada uno (M6)', async () => {
    rankings.listTopRated.mockResolvedValue(
      page([bookSummary({ id: 'b2', title: 'Pedro Páramo', rating_avg: 4.8, rating_users: 5 })]),
    );
    rankings.listPopular.mockResolvedValue(
      page([bookSummary({ id: 'b3', title: 'Aura', favorites_count: 3 })]),
    );
    renderHome();
    const top = section('Mejor calificados');
    expect(await within(top).findByText('4.8 de 5 · 5 lectores')).toBeInTheDocument();
    expect(within(top).getByRole('link', { name: 'Ver todos' })).toHaveAttribute(
      'href',
      '/rankings/top',
    );
    const popular = section('Populares');
    expect(await within(popular).findByText('3 favoritos')).toBeInTheDocument();
    expect(rankings.listTopRated).toHaveBeenCalledWith({ limit: 6 });
    expect(rankings.listPopular).toHaveBeenCalledWith({ limit: 6 });
  });

  it('elegir una categoría lleva al catálogo filtrado', async () => {
    const router = renderHome();
    await screen.findByRole('option', { name: 'Novela' });

    await userEvent.selectOptions(screen.getByLabelText('Categoría'), 'novela');

    expect(router.state.location.pathname).toBe('/books');
    expect(router.state.location.search).toBe('?genre=novela');
  });

  it('la búsqueda lleva al catálogo con el término', async () => {
    const router = renderHome();

    await userEvent.type(await screen.findByLabelText('Buscar por título o autor'), 'rulfo');

    await vi.waitFor(() => expect(router.state.location.search).toBe('?q=rulfo'));
    expect(router.state.location.pathname).toBe('/books');
  });

  it('Novedades sin libros o con error lo dice', async () => {
    books.listBooks.mockResolvedValue(page([]));
    renderHome();
    expect(
      await within(section('Novedades')).findByText('Todavía no hay libros en el catálogo'),
    ).toBeInTheDocument();
  });

  it('muestra el error de Novedades', async () => {
    books.listBooks.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'No se pudo conectar' }),
    );
    renderHome();
    expect(await within(section('Novedades')).findByRole('alert')).toHaveTextContent(
      'No se pudo conectar',
    );
  });
});
