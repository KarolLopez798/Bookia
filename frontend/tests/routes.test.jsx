// Tabla de rutas con carga diferida: cada ruta `lazy` resuelve a un componente (una exportación
// mal escrita solo fallaría al visitar la página) y la navegación a una de ellas funciona
import { render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../src/context/AuthContext.jsx';
import { ApiError } from '../src/services/apiClient.js';
import { routes } from '../src/routes.jsx';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../src/services/authService.js', () => auth);
vi.mock('../src/services/notificationsService.js', () => ({
  getUnreadCount: vi.fn(async () => ({ count: 0 })),
}));
vi.mock('../src/services/configService.js', () => ({
  getConfig: vi.fn(async () => ({ currency: 'MXN' })),
  listGenres: vi.fn(async () => []),
}));

/** Todas las rutas con `lazy`, con su ruta completa para el mensaje de error. */
function lazyRoutes(list, parent = '') {
  return list.flatMap((route) => {
    const path = route.index ? `${parent}/(índice)` : `${parent}/${route.path ?? ''}`;
    const own = route.lazy ? [[path.replace(/\/+/g, '/'), route.lazy]] : [];
    return [...own, ...lazyRoutes(route.children ?? [], route.path ? path : parent)];
  });
}

describe('routes', () => {
  it.each(lazyRoutes(routes))('%s carga un componente', async (_path, lazy) => {
    const { Component } = await lazy();
    expect(typeof Component).toBe('function');
  });

  it('las páginas de administración y de librería no van en el paquete inicial', () => {
    const paths = lazyRoutes(routes).map(([path]) => path);
    expect(paths).toEqual(expect.arrayContaining(['/admin/books', '/store/inventory', '/login']));
  });

  it('una ruta diferida se muestra al visitarla', async () => {
    auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
    const router = createMemoryRouter(routes, { initialEntries: ['/login'] });
    render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
  });
});
