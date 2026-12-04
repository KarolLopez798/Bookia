import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireRole } from '../../src/components/RequireRole.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { ProfilePage } from '../../src/pages/ProfilePage.jsx';
import { ApiError } from '../../src/services/apiClient.js';

const auth = vi.hoisted(() => ({
  me: vi.fn(),
  logout: vi.fn(),
  updateProfile: vi.fn(),
  changePassword: vi.fn(),
}));
vi.mock('../../src/services/authService.js', () => auth);
// La sección «Avisos» tiene sus propias pruebas (NotificationSettings.test.jsx)
vi.mock('../../src/components/NotificationSettings.jsx', () => ({
  NotificationSettings: () => null,
}));

const READER = { id: '1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };

function renderProfile(user = READER, path = '/me') {
  auth.me.mockResolvedValue(user);
  const router = createMemoryRouter(
    [
      {
        element: <RequireRole roles={['user']} />,
        children: [{ path: '/me', element: <ProfilePage /> }],
      },
      {
        element: <RequireRole roles={['store', 'admin']} />,
        children: [{ path: '/account', element: <ProfilePage /> }],
      },
    ],
    { initialEntries: [path] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
}

const passwordForm = () => screen.getByRole('form', { name: 'Contraseña' });

describe('ProfilePage', () => {
  beforeEach(() => vi.clearAllMocks());

  it('muestra los datos de la cuenta y las secciones del lector', async () => {
    renderProfile();
    expect(await screen.findByRole('heading', { name: 'Mi perfil' })).toBeInTheDocument();
    expect(screen.getByText('ana@ejemplo.com')).toBeInTheDocument();
    expect(screen.getByText('Lector')).toBeInTheDocument();
    // M5: favoritos y reseñas ya tienen su página
    expect(screen.getByRole('link', { name: 'Favoritos' })).toHaveAttribute(
      'href',
      '/me/favorites',
    );
    expect(screen.getByRole('link', { name: 'Reseñas publicadas' })).toHaveAttribute(
      'href',
      '/me/reviews',
    );
  });

  it('el acceso a las reservas del lector está activo (M4)', async () => {
    renderProfile();
    expect(await screen.findByRole('link', { name: 'Reservas' })).toHaveAttribute(
      'href',
      '/me/reservations',
    );
  });

  it('una librería ve su cuenta sin las secciones del lector', async () => {
    renderProfile({ ...READER, role: 'store' }, '/account');
    expect(await screen.findByRole('heading', { name: 'Mi cuenta' })).toBeInTheDocument();
    expect(screen.getByText('Librería')).toBeInTheDocument();
    expect(screen.queryByText(/Favoritos/)).not.toBeInTheDocument();
  });

  it('una librería no puede abrir el perfil del lector', async () => {
    renderProfile({ ...READER, role: 'store' }, '/me');
    expect(
      await screen.findByRole('heading', { name: 'No tienes permiso para ver esta página' }),
    ).toBeInTheDocument();
  });

  it('cambia el nombre visible y actualiza la sesión', async () => {
    auth.updateProfile.mockResolvedValue({ ...READER, name: 'Ana López' });
    renderProfile();
    const user = userEvent.setup();
    const field = await screen.findByRole('textbox', { name: 'Nombre visible' });
    await user.clear(field);
    await user.type(field, 'Ana López');
    await user.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(auth.updateProfile).toHaveBeenCalledWith({ name: 'Ana López' });
    expect(await screen.findByText('Nombre actualizado')).toBeInTheDocument();
    expect(screen.getAllByText('Ana López').length).toBeGreaterThan(0);
  });

  it('valida la contraseña nueva antes de enviarla', async () => {
    renderProfile();
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Mi perfil' });
    const form = passwordForm();
    await user.type(within(form).getByLabelText('Contraseña actual'), 'Actual123');
    await user.type(within(form).getByLabelText('Contraseña nueva'), 'corta');
    await user.type(within(form).getByLabelText('Repite la contraseña nueva'), 'corta');
    await user.click(within(form).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(
      await within(form).findByText(
        'La contraseña debe tener al menos 8 caracteres, con letras y números',
      ),
    ).toBeInTheDocument();
    expect(auth.changePassword).not.toHaveBeenCalled();
  });

  it('muestra en su campo una contraseña actual incorrecta', async () => {
    auth.changePassword.mockRejectedValue(
      new ApiError({
        status: 400,
        code: 'INVALID_PASSWORD',
        message: 'La contraseña actual no es correcta',
        details: [{ field: 'current_password', message: 'La contraseña actual no es correcta' }],
      }),
    );
    renderProfile();
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Mi perfil' });
    const form = passwordForm();
    await user.type(within(form).getByLabelText('Contraseña actual'), 'Mala1234');
    await user.type(within(form).getByLabelText('Contraseña nueva'), 'Nueva2026');
    await user.type(within(form).getByLabelText('Repite la contraseña nueva'), 'Nueva2026');
    await user.click(within(form).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(
      await within(form).findByText('La contraseña actual no es correcta'),
    ).toBeInTheDocument();
    expect(within(form).getByLabelText('Contraseña actual')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('cambia la contraseña y avisa del cierre de las otras sesiones', async () => {
    auth.changePassword.mockResolvedValue(null);
    renderProfile();
    const user = userEvent.setup();
    await screen.findByRole('heading', { name: 'Mi perfil' });
    const form = passwordForm();
    await user.type(within(form).getByLabelText('Contraseña actual'), 'Actual123');
    await user.type(within(form).getByLabelText('Contraseña nueva'), 'Nueva2026');
    await user.type(within(form).getByLabelText('Repite la contraseña nueva'), 'Nueva2026');
    await user.click(within(form).getByRole('button', { name: 'Cambiar contraseña' }));
    expect(auth.changePassword).toHaveBeenCalledWith({
      current_password: 'Actual123',
      new_password: 'Nueva2026',
    });
    expect(await screen.findByText(/Se han cerrado tus otras sesiones/)).toBeInTheDocument();
    expect(within(form).getByLabelText('Contraseña actual')).toHaveValue('');
  });
});
