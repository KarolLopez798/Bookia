// Sección «Avisos» del perfil y navegadores con push (V3 T015, FR-007)
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationSettings } from '../../src/components/NotificationSettings.jsx';
import { ApiError } from '../../src/services/apiClient.js';
import { decodePublicKey } from '../../src/utils/browserPush.js';
import { describeBrowser } from '../../src/utils/describeBrowser.js';

const service = vi.hoisted(() => ({
  getNotificationSettings: vi.fn(),
  updateNotificationSettings: vi.fn(),
  addPushSubscription: vi.fn(),
  removePushSubscription: vi.fn(),
  removeBrowserSubscription: vi.fn(),
}));
vi.mock('../../src/services/notificationSettingsService.js', () => service);

const CHROME = 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0 Safari/537.36';
const SETTINGS = {
  email: true,
  email_available: true,
  push_public_key: 'BAEC',
  push_subscriptions: [],
};
const BROWSER = {
  id: 'p1',
  endpoint: 'https://push/1',
  user_agent: CHROME,
  created_at: '2026-12-02T10:00:00Z',
};
const onSaved = vi.fn();

/** Navegador con push: `permission` es lo que responde la persona. */
function stubPush({ permission = 'granted', current = null } = {}) {
  const state = { subscription: current };
  const pushManager = {
    getSubscription: vi.fn(async () => state.subscription),
    subscribe: vi.fn(async () => {
      state.subscription = { endpoint: 'https://push/1', unsubscribe: vi.fn() };
      return state.subscription;
    }),
  };
  const registration = { pushManager };
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    permission: 'default',
    requestPermission: vi.fn(async () => {
      Notification.permission = permission;
      return permission;
    }),
  });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: {
      getRegistration: async () => registration,
      register: vi.fn(async () => registration),
      ready: Promise.resolve(registration),
    },
  });
  return pushManager;
}

const renderSettings = () => {
  render(<NotificationSettings email="ana@prueba.dev" onSaved={onSaved} />);
  return userEvent.setup();
};
const pushBox = () => screen.findByRole('checkbox', { name: 'Notificaciones de este navegador' });

beforeEach(() => {
  vi.clearAllMocks();
  delete navigator.serviceWorker;
  service.getNotificationSettings.mockResolvedValue(SETTINGS);
  service.updateNotificationSettings.mockImplementation(async (changes) => ({
    ...SETTINGS,
    ...changes,
  }));
  service.addPushSubscription.mockResolvedValue({});
  service.removePushSubscription.mockResolvedValue(null);
  service.removeBrowserSubscription.mockResolvedValue(undefined);
});

describe('correo', () => {
  it('se apaga y lo confirma', async () => {
    const user = renderSettings();
    const box = await screen.findByRole('checkbox', { name: 'Por correo' });
    expect(box).toBeChecked();
    expect(screen.getByText('En ana@prueba.dev.')).toBeInTheDocument();
    await user.click(box);
    expect(service.updateNotificationSettings).toHaveBeenCalledWith({ email: false });
    expect(box).not.toBeChecked();
    expect(onSaved).toHaveBeenCalledWith('Avisos por correo apagados');
  });

  it('si el servidor no envía correo, no se puede activar', async () => {
    service.getNotificationSettings.mockResolvedValue({ ...SETTINGS, email_available: false });
    renderSettings();
    expect(await screen.findByRole('checkbox', { name: 'Por correo' })).toBeDisabled();
  });

  it('un error al guardar se muestra y la casilla no cambia', async () => {
    service.updateNotificationSettings.mockRejectedValue(
      new ApiError({ status: 500, code: 'X', message: 'No se pudo guardar' }),
    );
    const user = renderSettings();
    const box = await screen.findByRole('checkbox', { name: 'Por correo' });
    await user.click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo guardar');
    expect(box).toBeChecked();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('este navegador', () => {
  it('sin soporte lo explica y no deja activarlo', async () => {
    renderSettings();
    expect(await pushBox()).toBeDisabled();
    expect(screen.getByText(/Este navegador no las admite/)).toBeInTheDocument();
  });

  it('al conceder el permiso se suscribe y lo guarda', async () => {
    const pushManager = stubPush();
    const user = renderSettings();
    const box = await pushBox();
    service.getNotificationSettings.mockResolvedValue({
      ...SETTINGS,
      push_subscriptions: [BROWSER],
    });
    await user.click(box);
    expect(pushManager.subscribe).toHaveBeenCalledWith({
      userVisibleOnly: true,
      applicationServerKey: decodePublicKey('BAEC'),
    });
    expect(service.addPushSubscription).toHaveBeenCalledWith('https://push/1');
    expect(await screen.findByText('Chrome en Windows')).toBeInTheDocument();
    expect(box).toBeChecked();
    expect(onSaved).toHaveBeenCalledWith('Este navegador te avisará');
  });

  it('si se deniega el permiso, lo explica sin error y no guarda nada', async () => {
    stubPush({ permission: 'denied' });
    const user = renderSettings();
    const box = await pushBox();
    await user.click(box);
    expect(await screen.findByText(/tiene bloqueadas las notificaciones/)).toBeInTheDocument();
    expect(box).not.toBeChecked();
    expect(service.addPushSubscription).not.toHaveBeenCalled();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('se desactiva y también se quita otro navegador', async () => {
    stubPush({ current: { endpoint: 'https://push/1' } });
    service.getNotificationSettings.mockResolvedValue({
      ...SETTINGS,
      push_subscriptions: [BROWSER],
    });
    const user = renderSettings();
    await user.click(await screen.findByRole('button', { name: /^Quitar Chrome en Windows/ }));
    expect(service.removePushSubscription).toHaveBeenCalledWith('p1');
    await user.click(await pushBox());
    expect(service.removeBrowserSubscription).toHaveBeenCalled();
    expect(onSaved).toHaveBeenCalledWith('Este navegador ya no te avisará');
  });
});

it('si solo está activado en otro navegador, este sigue sin marcar', async () => {
  stubPush({ current: { endpoint: 'https://push/de-aqui' } });
  service.getNotificationSettings.mockResolvedValue({ ...SETTINGS, push_subscriptions: [BROWSER] });
  renderSettings();
  expect(await pushBox()).not.toBeChecked();
});

it('describeBrowser distingue los navegadores que se parecen', () => {
  expect(describeBrowser(CHROME)).toBe('Chrome en Windows');
  expect(describeBrowser(`${CHROME} Edg/140`)).toBe('Edge en Windows');
  expect(describeBrowser('Mozilla/5.0 (iPhone) Version/18 Safari/604')).toBe('Safari en iOS');
  expect(describeBrowser('Mozilla/5.0 (X11; Linux) Firefox/140')).toBe('Firefox en Linux');
  expect(describeBrowser(null)).toBe('Navegador');
});
