// Campana de notificaciones y polling del contador (T061 y T070; FR-035, research V2-R9)
import { act, render, screen } from '@testing-library/react';
import { RouterProvider, createMemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationBell } from '../../src/components/NotificationBell.jsx';
import { AuthProvider } from '../../src/context/AuthContext.jsx';
import { NotificationsProvider } from '../../src/context/NotificationsContext.jsx';
import { ApiError } from '../../src/services/apiClient.js';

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
let visibility = 'visible';

function setVisibility(state) {
  visibility = state;
  document.dispatchEvent(new Event('visibilitychange'));
}

function renderBell(user = READER) {
  if (user) auth.me.mockResolvedValue(user);
  else auth.me.mockRejectedValue(new ApiError({ status: 401, code: 'UNAUTHENTICATED' }));
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <NotificationsProvider>
            <NotificationBell />
          </NotificationsProvider>
        ),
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

// Avanza los temporizadores simulados y deja que se resuelvan las promesas pendientes
const advance = (ms) => act(() => vi.advanceTimersByTimeAsync(ms));

describe('NotificationBell', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    notifications.getUnreadCount.mockResolvedValue({ count: 3 });
    config.getConfig.mockResolvedValue({ currency: 'MXN', notification_poll_ms: 30000 });
  });
  afterEach(() => {
    vi.useRealTimers();
    delete document.visibilityState;
  });

  it('anuncia las no leídas y empieza con el panel cerrado', async () => {
    renderBell();
    const bell = await screen.findByRole('button', { name: 'Notificaciones: 3 sin leer' });
    expect(bell).toHaveAttribute('aria-expanded', 'false');
    expect(bell).toHaveTextContent('3');
  });

  it('sin avisos pendientes no muestra contador', async () => {
    notifications.getUnreadCount.mockResolvedValue({ count: 0 });
    renderBell();
    const bell = await screen.findByRole('button', { name: 'Notificaciones' });
    expect(bell).not.toHaveTextContent('0');
  });

  it('muestra 99+ con muchas no leídas', async () => {
    notifications.getUnreadCount.mockResolvedValue({ count: 150 });
    renderBell();
    expect(
      await screen.findByRole('button', { name: 'Notificaciones: 150 sin leer' }),
    ).toHaveTextContent('99+');
  });

  it('consulta cada notification_poll_ms y se detiene con la pestaña oculta', async () => {
    vi.useFakeTimers();
    renderBell();
    await advance(0);
    // Al iniciar la sesión (y al navegar) se consulta una vez
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(1);
    await advance(30000);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(2);

    setVisibility('hidden');
    await advance(120000);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(2);

    // Al volver a la pestaña se actualiza al momento y se reanuda el polling
    setVisibility('visible');
    await advance(0);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(3);
    await advance(30000);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(4);
  });

  it('sin sesión no consulta nada', async () => {
    vi.useFakeTimers();
    renderBell(null);
    await advance(120000);
    expect(notifications.getUnreadCount).not.toHaveBeenCalled();
  });

  it('usa 60 s si la configuración no llega y sigue tras un error de red', async () => {
    vi.useFakeTimers();
    config.getConfig.mockRejectedValue(new Error('sin red'));
    notifications.getUnreadCount
      .mockRejectedValueOnce(new ApiError({ status: 0, code: 'NETWORK_ERROR' }))
      .mockResolvedValue({ count: 1 });
    renderBell();
    await advance(0);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(1);
    await advance(30000);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(1);
    await advance(30000);
    expect(notifications.getUnreadCount).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', { name: 'Notificaciones: 1 sin leer' })).toBeInTheDocument();
  });
});
