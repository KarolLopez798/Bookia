// Suscripción de este navegador a los avisos push (V3, FR-007)
import { afterEach, expect, it, vi } from 'vitest';
import { SUBSCRIBE_TIMEOUT_MS, subscribeBrowser } from '../../src/utils/browserPush.js';

function stubBrowser(subscribe) {
  const pushManager = { getSubscription: async () => null, subscribe };
  vi.stubGlobal('Notification', { requestPermission: async () => 'granted' });
  vi.stubGlobal('navigator', {
    serviceWorker: { register: async () => {}, ready: Promise.resolve({ pushManager }) },
  });
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('devuelve la suscripción del navegador', async () => {
  stubBrowser(async () => ({ endpoint: 'https://push.test/1' }));
  expect((await subscribeBrowser('AAAA')).endpoint).toBe('https://push.test/1');
});

it('si el servicio push no contesta, lo dice en lugar de esperar para siempre', async () => {
  vi.useFakeTimers();
  stubBrowser(() => new Promise(() => {}));
  const result = expect(subscribeBrowser('AAAA')).rejects.toThrow(/no responde/);
  await vi.advanceTimersByTimeAsync(SUBSCRIBE_TIMEOUT_MS);
  await result;
});
