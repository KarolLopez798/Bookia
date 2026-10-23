import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { MyFavoritesPage } from '../../src/pages/MyFavoritesPage.jsx';
import { bookSummary, page } from '../fixtures.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
const favorites = vi.hoisted(() => ({
  listFavorites: vi.fn(),
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
}));
const config = vi.hoisted(() => ({ getConfig: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
vi.mock('../../src/services/favoritesService.js', () => favorites);
vi.mock('../../src/services/configService.js', () => config);

const READER = { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };

function renderPage() {
  auth.me.mockResolvedValue(READER);
  const router = createMemoryRouter(
    [
      { path: '/me/favorites', element: <MyFavoritesPage /> },
      { path: '/books', element: <p>Catálogo</p> },
    ],
    { initialEntries: ['/me/favorites'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

describe('MyFavoritesPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.getConfig.mockResolvedValue({ currency: 'MXN' });
    favorites.removeFavorite.mockResolvedValue(null);
  });

  it('lista sus favoritos con la disponibilidad actual', async () => {
    favorites.listFavorites.mockResolvedValue(
      page([
        bookSummary({ is_favorite: true }),
        bookSummary({
          id: 'b2',
          title: 'Pedro Páramo',
          is_favorite: true,
          is_available: false,
          available_offers: 0,
        }),
      ]),
    );
    renderPage();

    const list = await screen.findByRole('region', { name: 'Libros favoritos' });
    expect(within(list).getAllByRole('link')).toHaveLength(2);
    expect(screen.getByText('2 libros')).toBeInTheDocument();
    expect(screen.getByText('Desde $379.00')).toBeInTheDocument();
    expect(screen.getByText('Sin existencias')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Favorito: Pedro Páramo' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('al quitar un favorito, la lista se actualiza', async () => {
    favorites.listFavorites
      .mockResolvedValueOnce(page([bookSummary({ is_favorite: true })]))
      .mockResolvedValueOnce(page([]));
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: 'Favorito: Cien años de soledad' }));

    expect(favorites.removeFavorite).toHaveBeenCalledWith('b1');
    expect(await screen.findByText('Todavía no tienes favoritos')).toBeInTheDocument();
    expect(favorites.listFavorites).toHaveBeenCalledTimes(2);
  });

  it('sin favoritos sugiere explorar el catálogo', async () => {
    favorites.listFavorites.mockResolvedValue(page([]));
    renderPage();
    expect(await screen.findByText('Todavía no tienes favoritos')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar el catálogo' })).toHaveAttribute(
      'href',
      '/books',
    );
  });
});
