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
// La campana de M4 consulta el contador de no leídas y la configuración del polling
vi.mock('../../src/services/notificationsService.js', () => ({
  getUnreadCount: vi.fn(async () => ({ count: 0 })),
}));
vi.mock('../../src/services/configService.js', () => ({
  getConfig: vi.fn(async () => ({ currency: 'MXN' })),
}));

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

  it('el visitante ve Inicio, Categorías, Catálogo, los rankings, Iniciar sesión y Crear cuenta', async () => {
    renderNav(null);
    expect(await screen.findByRole('link', { name: 'Crear cuenta' })).toBeInTheDocument();
    expect(navLabels()).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Mejor calificados',
      'Populares',
      'Iniciar sesión',
      'Crear cuenta',
    ]);
  });

  it('el lector ve sus reservas, su perfil y la campana, y nada de librería o administración', async () => {
    renderNav(userWith('user'));
    expect(await screen.findByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();
    expect(navLabels()).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Mejor calificados',
      'Populares',
      'Favoritos',
      'Reservas',
      'Perfil',
    ]);
    expect(screen.getByRole('link', { name: 'Favoritos' })).toHaveAttribute(
      'href',
      '/me/favorites',
    );
    expect(screen.getByRole('link', { name: 'Reservas' })).toHaveAttribute(
      'href',
      '/me/reservations',
    );
    // T106: la campana, junto al perfil, despliega el panel en lugar de navegar
    expect(screen.getByRole('button', { name: 'Notificaciones' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('la librería y el administrador ven sus enlaces', async () => {
    renderNav(userWith('admin'));
    expect(await screen.findByRole('link', { name: 'Administración' })).toBeInTheDocument();
    // La campana va antes de «Cuenta» (contracts/ui-routes.md § Navegación por rol)
    expect(navLabels()).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Mejor calificados',
      'Populares',
      'Administración',
      'Cuenta',
    ]);
    expect(linksFor('store').map(({ label }) => label)).toEqual([
      'Inicio',
      'Categorías',
      'Catálogo',
      'Mejor calificados',
      'Populares',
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
