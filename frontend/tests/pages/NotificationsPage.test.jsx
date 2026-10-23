// Página de notificaciones (/notifications; T070, FR-035): leer, marcar y estado vacío
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { NotificationsProvider } from '../../src/context/NotificationsContext.jsx';
import { NotificationsPage } from '../../src/pages/NotificationsPage.jsx';
import { page } from '../fixtures.js';
import { notification } from '../reservationFixtures.js';

const auth = vi.hoisted(() => ({ me: vi.fn(), logout: vi.fn() }));
vi.mock('../../src/services/authService.js', () => auth);
const service = vi.hoisted(() => ({
  listNotifications: vi.fn(),
  getUnreadCount: vi.fn(),
  markNotificationRead: vi.fn(),
  markAllNotificationsRead: vi.fn(),
}));
vi.mock('../../src/services/notificationsService.js', () => service);
const config = vi.hoisted(() => ({ getConfig: vi.fn(), listGenres: vi.fn() }));
vi.mock('../../src/services/configService.js', () => config);

const READ = notification({
  id: 'n2',
  type: 'application_approved',
  message: 'Se aprobó tu solicitud.',
  link: '/store',
  read_at: '2026-10-22T20:00:00Z',
  created_at: '2026-10-21T10:00:00Z',
});

function renderPage() {
  auth.me.mockResolvedValue({ id: 'u1', name: 'Ana', email: 'a@e.com', role: 'user', store: null });
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <NotificationsProvider />,
        children: [
          { path: 'notifications', element: <NotificationsPage /> },
          { path: 'me/reservations', element: <p>Mis reservas</p> },
        ],
      },
    ],
    { initialEntries: ['/notifications'] },
  );
  render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

describe('NotificationsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    config.getConfig.mockResolvedValue({ currency: 'MXN' });
    service.listNotifications.mockResolvedValue(page([notification(), READ]));
    service.getUnreadCount.mockResolvedValue({ count: 1 });
    service.markNotificationRead.mockResolvedValue(null);
    service.markAllNotificationsRead.mockResolvedValue(null);
  });

  it('lista las notificaciones y distingue las no leídas con texto', async () => {
    renderPage();
    const unread = (await screen.findByText(/aceptó tu reserva de «Aura»/)).closest('li');
    expect(within(unread).getByText('Nueva')).toBeInTheDocument();
    const read = screen.getByText('Se aprobó tu solicitud.').closest('li');
    expect(within(read).queryByText('Nueva')).not.toBeInTheDocument();
    expect(within(read).queryByRole('button', { name: /Marcar/ })).not.toBeInTheDocument();
    expect(service.listNotifications).toHaveBeenCalledWith({ page: 1 });
  });

  it('marca una como leída y actualiza el contador', async () => {
    renderPage();
    const user = userEvent.setup();
    const unread = (await screen.findByText(/aceptó tu reserva/)).closest('li');
    await user.click(within(unread).getByRole('button', { name: 'Marcar como leída' }));
    expect(service.markNotificationRead).toHaveBeenCalledWith('n1');
    expect(service.listNotifications).toHaveBeenCalledTimes(2);
    expect(service.getUnreadCount.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('al abrir un aviso lo marca como leído y navega a su enlace', async () => {
    const router = renderPage();
    const user = userEvent.setup();
    const unread = (await screen.findByText(/aceptó tu reserva/)).closest('li');
    await user.click(within(unread).getByRole('link', { name: 'Ver' }));
    expect(await screen.findByText('Mis reservas')).toBeInTheDocument();
    expect(service.markNotificationRead).toHaveBeenCalledWith('n1');
    expect(router.state.location.pathname).toBe('/me/reservations');
  });

  it('marca todas como leídas', async () => {
    renderPage();
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Marcar todas como leídas' }));
    expect(service.markAllNotificationsRead).toHaveBeenCalled();
    expect(await screen.findByText('Notificaciones marcadas como leídas')).toBeInTheDocument();
  });

  it('sin notificaciones muestra un estado vacío con una acción', async () => {
    service.listNotifications.mockResolvedValue(page([]));
    service.getUnreadCount.mockResolvedValue({ count: 0 });
    renderPage();
    expect(await screen.findByText('No tienes notificaciones')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explorar el catálogo' })).toHaveAttribute(
      'href',
      '/books',
    );
    expect(
      screen.queryByRole('button', { name: 'Marcar todas como leídas' }),
    ).not.toBeInTheDocument();
  });
});
