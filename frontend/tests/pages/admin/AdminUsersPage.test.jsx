// Gestión de usuarios del administrador (V3 T003; FR-001 a FR-004)
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { impactLines } from '../../../src/components/UserStatusDialog.jsx';
import { AdminUsersPage } from '../../../src/pages/admin/AdminUsersPage.jsx';
import { ApiError } from '../../../src/services/apiClient.js';
import { page } from '../../fixtures.js';

const users = vi.hoisted(() => ({
  listUsers: vi.fn(),
  getDeactivationImpact: vi.fn(),
  deactivateUser: vi.fn(),
  reactivateUser: vi.fn(),
  grantAdmin: vi.fn(),
  revokeAdmin: vi.fn(),
}));
vi.mock('../../../src/services/usersService.js', () => users);
vi.mock('../../../src/hooks/useAuth.js', () => ({
  useAuth: () => ({ user: { id: 'u0', role: 'admin' }, status: 'ready' }),
}));

const account = (overrides = {}) => ({
  id: 'u1',
  name: 'Ana Pérez',
  email: 'ana@prueba.dev',
  role: 'user',
  status: 'active',
  created_at: '2026-12-02T10:00:00Z',
  ...overrides,
});
const ME = account({ id: 'u0', name: 'Yo', email: 'yo@prueba.dev', role: 'admin' });
const OFF = account({ id: 'u2', name: 'Luis', email: 'luis@prueba.dev', status: 'disabled' });
const NO_IMPACT = { active_reservations: 0, pending_application: false, store: null };

function renderPage(path = '/admin/users') {
  const router = createMemoryRouter([{ path: '/admin/users', element: <AdminUsersPage /> }], {
    initialEntries: [path],
  });
  render(<RouterProvider router={router} />);
  return router;
}
const deactivateAna = { name: 'Desactivar la cuenta de Ana Pérez (ana@prueba.dev)' };

beforeEach(() => {
  users.listUsers.mockReset().mockResolvedValue(page([ME, account(), OFF]));
  users.getDeactivationImpact.mockReset().mockResolvedValue(NO_IMPACT);
  users.deactivateUser.mockReset().mockResolvedValue(account({ status: 'disabled' }));
  users.reactivateUser.mockReset().mockResolvedValue(account());
});

describe('AdminUsersPage', () => {
  it('muestra cada cuenta con su rol y su estado, y ninguna acción sobre la propia', async () => {
    renderPage();
    const row = (await screen.findByText('Ana Pérez')).closest('tr');
    for (const text of ['ana@prueba.dev', 'Lector', 'Activa']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByText('3 cuentas')).toBeInTheDocument();
    const own = screen.getByText('yo@prueba.dev').closest('tr');
    expect(within(own).queryByRole('button')).not.toBeInTheDocument();
    expect(within(own).getByText('Tu cuenta')).toBeInTheDocument();
  });

  it('la búsqueda y los filtros se combinan en la URL y vuelven a la primera página', async () => {
    const router = renderPage('/admin/users?role=user&page=2');
    const user = userEvent.setup();
    await user.selectOptions(await screen.findByLabelText('Estado'), 'Desactivada');
    expect(router.state.location.search).toBe('?role=user&status=disabled');
    await user.type(screen.getByLabelText('Buscar por nombre o correo'), 'jose');
    const expected = { q: 'jose', page: 1, role: 'user', status: 'disabled' };
    await vi.waitFor(() => expect(users.listUsers).toHaveBeenLastCalledWith(expected));
    expect(router.state.location.search).toBe('?role=user&status=disabled&q=jose');
  });

  it('sin resultados ofrece limpiar los filtros', async () => {
    users.listUsers.mockResolvedValue(page([]));
    const router = renderPage('/admin/users?q=nadie');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Limpiar filtros' }));
    expect(router.state.location.search).toBe('');
  });

  it('desactiva tras mostrar el impacto, con el motivo, y recarga la lista', async () => {
    users.getDeactivationImpact.mockResolvedValue({ ...NO_IMPACT, active_reservations: 2 });
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', deactivateAna));
    const dialog = screen.getByRole('dialog', { name: '¿Desactivar la cuenta de Ana Pérez?' });
    expect(await within(dialog).findByText('Se cancelarán 2 reservas.')).toBeInTheDocument();
    await user.type(within(dialog).getByLabelText('Motivo (opcional)'), ' Spam ');
    await user.click(within(dialog).getByRole('button', { name: 'Desactivar cuenta' }));
    expect(users.deactivateUser).toHaveBeenCalledWith('u1', 'Spam');
    expect(await screen.findByText('Cuenta desactivada')).toBeInTheDocument();
    expect(users.listUsers).toHaveBeenCalledTimes(2);
  });

  it('sin conocer el impacto no deja confirmar', async () => {
    users.getDeactivationImpact.mockRejectedValue(
      new ApiError({ status: 500, code: 'INTERNAL', message: 'No disponible' }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', deactivateAna));
    expect(await screen.findByText('No disponible')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Desactivar cuenta' })).toBeDisabled();
  });

  it('reactiva una cuenta y muestra en el diálogo el error de la API', async () => {
    users.reactivateUser.mockRejectedValueOnce(
      new ApiError({ status: 409, code: 'ALREADY_ACTIVE', message: 'La cuenta ya está activa' }),
    );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Reactivar la cuenta de Luis/ }));
    await user.click(screen.getByRole('button', { name: 'Reactivar cuenta' }));
    expect(await screen.findByText('La cuenta ya está activa')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reactivar cuenta' }));
    expect(await screen.findByText('Cuenta reactivada')).toBeInTheDocument();
    expect(users.getDeactivationImpact).not.toHaveBeenCalled();
  });

  it('nombra administrador tras mostrar qué pierde, y explica si no se puede (N6)', async () => {
    users.getDeactivationImpact.mockResolvedValue({ ...NO_IMPACT, active_reservations: 1 });
    users.grantAdmin
      .mockReset()
      .mockRejectedValueOnce(
        new ApiError({ status: 409, code: 'EMAIL_NOT_VERIFIED', message: 'Falta su correo' }),
      );
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Hacer admin a Ana Pérez/ }));
    const dialog = screen.getByRole('dialog', { name: /administración a Ana Pérez/ });
    expect(await within(dialog).findByText('Se cancelará 1 reserva.')).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Hacer administrador' });
    await user.click(confirm);
    expect(await within(dialog).findByText('Falta su correo')).toBeInTheDocument();
    await user.click(confirm);
    expect(users.grantAdmin).toHaveBeenCalledWith('u1');
    expect(
      await screen.findByText('Ana Pérez ya tiene acceso de administración'),
    ).toBeInTheDocument();
  });

  it('retira el rol a otro administrador; ni librerías ni cuentas desactivadas se nombran', async () => {
    users.revokeAdmin.mockReset().mockResolvedValue(account());
    const boss = account({ id: 'u3', name: 'Eva', role: 'admin' });
    const shop = account({ id: 'u4', name: 'Local', role: 'store' });
    users.listUsers.mockResolvedValue(page([ME, OFF, boss, shop]));
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /^Quitar admin a Eva/ }));
    expect(screen.queryByRole('button', { name: /^Hacer admin/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Retirar acceso' }));
    expect(users.revokeAdmin).toHaveBeenCalledWith('u3');
    expect(await screen.findByText('Eva ya no tiene acceso de administración')).toBeInTheDocument();
  });

  it('en el móvil muestra tarjetas en lugar de la tabla', async () => {
    vi.stubGlobal('matchMedia', (query) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    renderPage();
    const list = await screen.findByRole('list', { name: 'Cuentas' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getByRole('button', deactivateAna)).toBeInTheDocument();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});

describe('impactLines', () => {
  it('sin consecuencias no dice nada', () => expect(impactLines(NO_IMPACT)).toEqual([]));

  it('explica lo que pasa con la solicitud, la librería y sus reservas', () => {
    const store = {
      name: 'La Esquina',
      status: 'active',
      pending_reservations: 1,
      accepted_reservations: 2,
    };
    expect(impactLines({ active_reservations: 1, pending_application: true, store })).toEqual([
      'Se cancelará 1 reserva.',
      'Se rechazará su solicitud de librería.',
      'Se suspenderá su librería «La Esquina».',
      'Se rechazará 1 reserva pendiente de sus lectores.',
      'Nadie podrá confirmar la recogida de 2 reservas aceptadas: vencerán en su fecha límite si no reactivas la cuenta.',
    ]);
  });
});
