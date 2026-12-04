// Quitar los avisos de este navegador al apagarlos o al cerrar sesión (V3 T023)
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { removeBrowserSubscription } from '../../src/services/notificationSettingsService.js';

const push = vi.hoisted(() => ({ getBrowserSubscription: vi.fn() }));
vi.mock('../../src/utils/browserPush.js', () => push);

describe('removeBrowserSubscription', () => {
  let fetchMock;
  beforeEach(() => {
    fetchMock = vi.fn().mockResolvedValue({ status: 204, ok: true });
    vi.stubGlobal('fetch', fetchMock);
  });

  it('avisa a la API y después lo quita del navegador', async () => {
    const unsubscribe = vi.fn();
    push.getBrowserSubscription.mockResolvedValue({ endpoint: 'https://push/1', unsubscribe });
    await removeBrowserSubscription();
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/me/pushSubscriptions/unsubscribe');
    expect(JSON.parse(options.body)).toEqual({ endpoint: 'https://push/1' });
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('sin suscripción no hace ninguna petición', async () => {
    push.getBrowserSubscription.mockResolvedValue(null);
    await removeBrowserSubscription();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
