import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { RegisterPage } from '../../src/pages/RegisterPage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const auth = vi.hoisted(() => ({ register: vi.fn(), logout: vi.fn(), me: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);

const READER = { id: '1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };

function renderAt(initialEntry = '/register') {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>Inicio</p> },
      { path: '/me', element: <p>Mi perfil</p> },
      { path: '/register', element: <RegisterPage /> },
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

async function fill({
  name = 'Ana',
  email = 'ana@ejemplo.com',
  password = 'Lectura2026',
  confirm,
}) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Nombre visible'), name);
  await user.type(screen.getByLabelText('Correo electrónico'), email);
  await user.type(screen.getByLabelText('Contraseña'), password);
  await user.type(screen.getByLabelText('Repite la contraseña'), confirm ?? password);
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
}

describe('RegisterPage', () => {
  beforeEach(() => {
    auth.me.mockReset().mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
    auth.register.mockReset();
  });

  it('aplica la política de contraseña en el cliente con el mismo mensaje que la API', async () => {
    renderAt();
    await fill({ password: 'abcdefgh' });
    expect(
      await screen.findByText(
        'La contraseña debe tener al menos 8 caracteres, con letras y números',
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('aria-invalid', 'true');
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('avisa si las contraseñas no coinciden', async () => {
    renderAt();
    await fill({ confirm: 'Otra2026x' });
    expect(await screen.findByText('Las contraseñas no coinciden')).toBeInTheDocument();
    expect(auth.register).not.toHaveBeenCalled();
  });

  it('muestra un correo ya registrado en su campo', async () => {
    auth.register.mockRejectedValue(
      new ApiError({
        status: 409,
        code: 'EMAIL_TAKEN',
        message: 'Ya existe una cuenta con ese correo',
      }),
    );
    renderAt();
    await fill({});
    expect(await screen.findByText('Ya existe una cuenta con ese correo')).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Crear cuenta' })).toBeEnabled();
  });

  it('crea la cuenta sin enviar la confirmación y vuelve a next', async () => {
    auth.register.mockResolvedValue(READER);
    const router = renderAt('/register?next=%2Fme');
    await fill({});
    expect(await screen.findByText('Mi perfil')).toBeInTheDocument();
    expect(auth.register).toHaveBeenCalledWith({
      name: 'Ana',
      email: 'ana@ejemplo.com',
      password: 'Lectura2026',
    });
    expect(router.state.location.pathname).toBe('/me');
  });

  it('ignora un next externo', async () => {
    auth.register.mockResolvedValue(READER);
    renderAt('/register?next=%2F%2Fejemplo.com');
    await fill({});
    expect(await screen.findByText('Inicio')).toBeInTheDocument();
  });
});
