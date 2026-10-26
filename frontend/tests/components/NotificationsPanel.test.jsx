// Panel desplegable de notificaciones junto al perfil (T106)
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from '../../src/components/NotificationBell.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { NotificationsProvider } from '../../src/context/NotificationsContext.jsx';
import { page } from '../fixtures.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
const notifications = vi.hoisted(() => ({
  getUnreadCount: vi.fn(),
  listNotifications: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));
vi.mock('../../src/services/notificationsService.js', () => notifications);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);

const READER = { id: 'u1', name: 'Ana', email: 'ana@ejemplo.com', role: 'user', store: null };

const notification = (id, overrides = {}) => ({
  id,
  type: 'reservation_accepted',
  message: `Aviso ${id}`,
  link: '/me/reservations',
  read_at: null,
  created_at: '2026-10-24T10:00:00Z',
  ...overrides,
});

function renderBell() {
  const router = createMemoryRouter(
    [
      {
        element: <NotificationsProvider />,
        children: [
          {
            path: '/',
            element: (
              <>
                <NotificationBell />
                <p>Fuera del panel</p>
              </>
            ),
          },
          { path: '/me/reservations', element: <p>Mis reservas</p> },
          { path: '/notifications', element: <p>Todas las notificaciones</p> },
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
  return router;
}

async function openPanel(user) {
  await user.click(await screen.findByRole('button', { name: /^Notificaciones/ }));
  return screen.findByRole('region', { name: 'Notificaciones' });
}

describe('NotificationsPanel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    auth.me.mockResolvedValue(READER);
    config.getConfig.mockResolvedValue({ notification_poll_ms: 60000 });
    notifications.getUnreadCount.mockResolvedValue({ count: 1 });
    notifications.listNotifications.mockResolvedValue(
      page([notification('n1'), notification('n2', { read_at: '2026-10-24T11:00:00Z' })]),
    );
    notifications.markNotificationRead.mockResolvedValue(null);
    notifications.markAllNotificationsRead.mockResolvedValue(null);
  });

  it('se despliega en la misma página con tarjetas, y marca las nuevas', async () => {
    const router = renderBell();
    const user = userEvent.setup();
    const panel = await openPanel(user);
    expect(screen.getByRole('button', { name: /^Notificaciones/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(await within(panel).findByText('Aviso n1')).toBeInTheDocument();
    expect(within(panel).getByText('Aviso n2')).toBeInTheDocument();
    expect(within(panel).getAllByText('Nueva')).toHaveLength(1);
    expect(router.state.location.pathname).toBe('/');
    expect(notifications.listNotifications).toHaveBeenCalledWith({ page: 1 });
  });

  it('abrir una tarjeta la marca como leída, cierra el panel y lleva a su destino', async () => {
    const router = renderBell();
    const user = userEvent.setup();
    const panel = await openPanel(user);
    await user.click(await within(panel).findByRole('button', { name: /Aviso n1/ }));
    expect(notifications.markNotificationRead).toHaveBeenCalledWith('n1');
    expect(await screen.findByText('Mis reservas')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/me/reservations');
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).not.toBeInTheDocument();
  });

  it('se cierra con Esc devolviendo el foco a la campana, y con un clic fuera', async () => {
    renderBell();
    const user = userEvent.setup();
    await openPanel(user);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Notificaciones/ })).toHaveFocus();

    await openPanel(user);
    await user.click(screen.getByText('Fuera del panel'));
    expect(screen.queryByRole('region', { name: 'Notificaciones' })).not.toBeInTheDocument();
  });

  it('marca todas como leídas y carga más páginas', async () => {
    notifications.listNotifications
      .mockResolvedValueOnce(page([notification('n1')], { total_pages: 2 }))
      .mockResolvedValueOnce(page([notification('n3', { message: 'Aviso antiguo' })], { page: 2 }));
    renderBell();
    const user = userEvent.setup();
    const panel = await openPanel(user);
    await user.click(await within(panel).findByRole('button', { name: 'Cargar más' }));
    expect(await within(panel).findByText('Aviso antiguo')).toBeInTheDocument();
    expect(within(panel).getByText('Aviso n1')).toBeInTheDocument();
    expect(notifications.listNotifications).toHaveBeenLastCalledWith({ page: 2 });

    await user.click(within(panel).getByRole('button', { name: 'Marcar todas como leídas' }));
    expect(notifications.markAllNotificationsRead).toHaveBeenCalled();
    await waitFor(() => expect(within(panel).queryByText('Nueva')).not.toBeInTheDocument());
  });

  it('se abre hacia el lado de la pantalla en el que está la campana (B2)', async () => {
    renderBell();
    const user = userEvent.setup();
    const bell = await screen.findByRole('button', { name: /^Notificaciones/ });
    // En la mitad izquierda (menú móvil o cabecera partida): el panel se alinea a la izquierda
    bell.getBoundingClientRect = () => ({ left: 20, width: 44 });
    await user.click(bell);
    expect(await screen.findByRole('region', { name: 'Notificaciones' })).toHaveClass('left-0');
    await user.keyboard('{Escape}');
    // En la mitad derecha (cabecera de escritorio): a la derecha
    bell.getBoundingClientRect = () => ({ left: window.innerWidth - 60, width: 44 });
    await user.click(bell);
    expect(await screen.findByRole('region', { name: 'Notificaciones' })).toHaveClass('right-0');
  });

  it('enlaza con la página de todas las notificaciones y avisa si no hay ninguna', async () => {
    notifications.listNotifications.mockResolvedValue(page([]));
    notifications.getUnreadCount.mockResolvedValue({ count: 0 });
    renderBell();
    const user = userEvent.setup();
    const panel = await openPanel(user);
    expect(await within(panel).findByText('No tienes notificaciones.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('link', { name: 'Ver todas' }));
    expect(await screen.findByText('Todas las notificaciones')).toBeInTheDocument();
  });
});
