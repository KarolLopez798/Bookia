import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Layout } from '../../src/components/Layout.jsx';
import { linksFor } from '../../src/components/NavBar.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);

const userWith = (role) => ({ id: '1', name: 'Ana', email: 'ana@ejemplo.com', role, store: null });

function renderNav(user) {
  if (user) auth.me.mockResolvedValue(user);
  else auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <p>Inicio</p> },
          { path: 'me', element: <p>Perfil</p> },
        ],
      },
    ],
    { initialEntries: ['/'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

const navLabels = () =>
  screen
    .getAllByRole('link')
    .map((link) => link.textContent)
    .filter((label) => label !== 'Bookia');

describe('NavBar', () => {
  beforeEach(() => vi.clearAllMocks());

  it('el visitante ve Inicio, Categorías, Catálogo, Iniciar sesión y Crear cuenta', async () => {
    renderNav(null);
    expect(await screen.findByRole('link', { name: 'Crear cuenta' })).toBeInTheDocument();
    expect(navLabels()).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Iniciar sesión',
      'Crear cuenta',
    ]);
  });

  it('el lector ve su perfil y ninguna opción de librería o administración', async () => {
    renderNav(userWith('user'));
    expect(await screen.findByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    expect(navLabels()).toEqual(['Inicio', 'Categorías', 'Catálogo', 'Favoritos', 'Perfil']);
    expect(screen.getByRole('link', { name: 'Favoritos' })).toHaveAttribute(
      'href',
      '/me/favorites',
    );
  });

  it('la librería y el administrador ven sus enlaces', async () => {
    renderNav(userWith('admin'));
    expect(await screen.findByRole('link', { name: 'Administración' })).toBeInTheDocument();
    expect(navLabels()).toEqual(['Inicio', 'Categorías', 'Catálogo', 'Administración', 'Cuenta']);
    expect(linksFor('store').map(({ label }) => label)).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Mi librería',
      'Cuenta',
    ]);
    expect(linksFor('store').find(({ label }) => label === 'Mi librería').to).toBe('/store');
  });

  it('el menú móvil indica su estado y se cierra con Esc', async () => {
    renderNav(null);
    const user = userEvent.setup();
    const toggle = await screen.findByRole('button', { name: 'Abrir menú' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveAttribute('aria-controls', 'main-menu');

    await user.click(toggle);
    expect(screen.getByRole('button', { name: 'Cerrar menú' })).toHaveAttribute(
      'aria-expanded',
      'true',
    );

    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Abrir menú' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });
});
