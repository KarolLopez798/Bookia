import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FavoriteButton } from '../../src/components/FavoriteButton.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { useAuth } from '../../src/hooks/useAuth.js';
import { ApiError } from '../../src/services/apiClient.js';
import { bookSummary } from '../fixtures.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
const favorites = vi.hoisted(() => ({ addFavorite: vi.fn(), removeFavorite: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
vi.mock('../../src/services/favoritesService.js', () => favorites);

const READER = { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };

/** Muestra el estado de la sesión junto al botón, para saber cuándo se ha resuelto. */
function WithSession(props) {
  const { status } = useAuth();
  return (
    <>
      <p>Sesión: {status}</p>
      <FavoriteButton {...props} />
    </>
  );
}

function renderButton({ user = READER, book = bookSummary(), variant } = {}) {
  if (user) auth.me.mockResolvedValue(user);
  else auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  const router = createMemoryRouter(
    [
      { path: '/books/:id', element: <WithSession book={book} variant={variant} /> },
      { path: '/login', element: <p>Inicio de sesión</p> },
    ],
    { initialEntries: ['/books/b1?desde=catalogo'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

describe('FavoriteButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    favorites.addFavorite.mockResolvedValue(null);
    favorites.removeFavorite.mockResolvedValue(null);
  });

  it('el lector lo marca y lo desmarca con aria-pressed', async () => {
    renderButton();
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'Favorito' });
    expect(button).toHaveAttribute('aria-pressed', 'false');

    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'true');
    expect(favorites.addFavorite).toHaveBeenCalledWith('b1');

    await user.click(button);
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(favorites.removeFavorite).toHaveBeenCalledWith('b1');
  });

  it('parte del estado is_favorite del libro y avisa si no se puede guardar', async () => {
    favorites.removeFavorite.mockRejectedValue(
      new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Sin conexión' }),
    );
    renderButton({ book: bookSummary({ is_favorite: true }), variant: 'icon' });
    const user = userEvent.setup();
    const button = await screen.findByRole('button', { name: 'Favorito: Cien años de soledad' });
    expect(button).toHaveAttribute('aria-pressed', 'true');

    await user.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar el favorito');
    expect(button).toHaveAttribute('aria-pressed', 'true');
  });

  it('un visitante va a iniciar sesión y vuelve a la misma página', async () => {
    const router = renderButton({ user: null });
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Favorito' }));
    expect(await screen.findByText('Inicio de sesión')).toBeInTheDocument();
    expect(router.state.location.search).toBe(
      `?next=${encodeURIComponent('/books/b1?desde=catalogo')}`,
    );
    expect(favorites.addFavorite).not.toHaveBeenCalled();
  });

  it('las cuentas de librería y de administración no lo ven', async () => {
    renderButton({ user: { ...READER, role: 'store' } });
    expect(await screen.findByText('Sesión: authenticated')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
