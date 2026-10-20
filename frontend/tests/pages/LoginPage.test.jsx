import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAdmin } from '../../src/components/RequireAdmin.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { LoginPage } from '../../src/pages/LoginPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const auth = vi.hoisted(() => ({ login: vi.fn(), logout: vi.fn(), me: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);

const ADMIN = { id: '1', name: 'Admin', email: 'admin@ejemplo.com', role: 'admin' };
const anonymous = () =>
  new ApiError({ status: 401, code: 'UNAUTHENTICATED', message: 'Inicia sesión' });

function renderAt(initialEntry) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Catálogo</p> },
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireAdmin />,
        children: [{ path: '/admin/books', element: <p>Gestión de libros</p> }],
      },
    ],
    { initialEntries: [initialEntry] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

async function fillAndSubmit(email, password) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Correo electrónico'), email);
  await user.type(screen.getByLabelText('Contraseña'), password);
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
}

describe('LoginPage y RequireAdmin', () => {
  beforeEach(() => {
    auth.me.mockReset().mockRejectedValue(anonymous());
    auth.login.mockReset();
  });

  it('una ruta de administración sin sesión redirige al login con ?next=', async () => {
    const router = renderAt('/admin/books');

    expect(await screen.findByRole('heading', { name: 'Iniciar sesión' })).toBeInTheDocument();
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Fbooks');
  });

  it('tras iniciar sesión vuelve a la ruta indicada en next', async () => {
    auth.login.mockResolvedValue(ADMIN);
    renderAt('/login?next=%2Fadmin%2Fbooks');

    await fillAndSubmit('admin@ejemplo.com', 'Clave1234');

    expect(await screen.findByText('Gestión de libros')).toBeInTheDocument();
    expect(auth.login).toHaveBeenCalledWith('admin@ejemplo.com', 'Clave1234');
  });

  it('ignora un next externo y vuelve al catálogo', async () => {
    auth.login.mockResolvedValue(ADMIN);
    renderAt('/login?next=%2F%2Fejemplo.com');

    await fillAndSubmit('admin@ejemplo.com', 'Clave1234');

    expect(await screen.findByText('Catálogo')).toBeInTheDocument();
  });

  it('muestra el mensaje genérico de la API si las credenciales fallan', async () => {
    auth.login.mockRejectedValue(
      new ApiError({
        status: 401,
        code: 'INVALID_CREDENTIALS',
        message: 'Correo o contraseña incorrectos',
      }),
    );
    renderAt('/login');

    await fillAndSubmit('admin@ejemplo.com', 'mala');

    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos');
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled();
  });

  it('muestra los errores de validación junto a su campo', async () => {
    auth.login.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'VALIDATION_ERROR',
        message: 'Datos no válidos',
        details: [{ field: 'email', message: 'Correo no válido' }],
      }),
    );
    renderAt('/login');

    await fillAndSubmit('no-es-un-correo', 'x');

    expect(await screen.findByText('Correo no válido')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
  });

  it('un usuario sin rol admin ve la página de sin permiso', async () => {
    auth.me.mockResolvedValue({ ...ADMIN, role: 'user' });
    renderAt('/admin/books');

    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta página' }),
    ).toBeInTheDocument();
  });
});
