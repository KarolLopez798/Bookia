// Service worker de los avisos push (V3 T023, research V3-R4): se ejecuta el archivo tal como se
// publica, con un `self` simulado
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const SOURCE = readFileSync(path.resolve(import.meta.dirname, '../public/sw.js'), 'utf8');
const ORIGIN = 'https://bookia.test';
let handlers;
let self;
let fetchMock;

/** Lanza un evento y espera a lo que pasó a waitUntil. */
async function dispatch(type, event = {}) {
  let work;
  handlers[type]({ ...event, waitUntil: (promise) => (work = promise) });
  await work;
}
const respond = (items) => fetchMock.mockResolvedValue({ ok: true, json: async () => ({ items }) });

beforeEach(() => {
  handlers = {};
  fetchMock = vi.fn();
  self = {
    addEventListener: (type, handler) => (handlers[type] = handler),
    location: { origin: ORIGIN },
    registration: { showNotification: vi.fn(async () => {}) },
    clients: { matchAll: vi.fn(async () => []), openWindow: vi.fn(async () => {}) },
  };
  new Function('self', 'fetch', SOURCE)(self, fetchMock);
});

describe('push', () => {
  const shown = () => self.registration.showNotification.mock.calls[0];

  it('muestra el último aviso sin leer, pedido con la sesión', async () => {
    respond([{ id: 'n1', message: 'Aceptaron tu reserva', link: '/me/reservations' }]);
    await dispatch('push');
    expect(fetchMock).toHaveBeenCalledWith('/api/notifications?unread=1&limit=1', {
      credentials: 'include',
    });
    expect(shown()[0]).toBe('Bookia');
    expect(shown()[1]).toMatchObject({
      body: 'Aceptaron tu reserva',
      tag: 'n1',
      data: { link: '/me/reservations' },
    });
  });

  it.each([
    ['sin conexión', () => fetchMock.mockRejectedValue(new Error('offline'))],
    ['sin sesión', () => fetchMock.mockResolvedValue({ ok: false, status: 401 })],
    ['sin avisos pendientes', () => respond([])],
  ])('%s muestra un aviso genérico', async (_case, prepare) => {
    prepare();
    await dispatch('push');
    expect(shown()[1]).toMatchObject({
      body: 'Tienes avisos nuevos en Bookia.',
      data: { link: '/notifications' },
    });
  });
});

describe('pulsar la notificación', () => {
  const click = (link) => ({ notification: { close: vi.fn(), data: { link } } });

  it('usa una pestaña abierta de Bookia', async () => {
    const tab = { focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
    self.clients.matchAll.mockResolvedValue([tab]);
    await dispatch('notificationclick', click('/me/reservations'));
    expect(tab.focus).toHaveBeenCalled();
    expect(tab.navigate).toHaveBeenCalledWith(`${ORIGIN}/me/reservations`);
    expect(self.clients.openWindow).not.toHaveBeenCalled();
  });

  it('sin pestañas abre una, y nunca sale de Bookia', async () => {
    await dispatch('notificationclick', click('/store'));
    expect(self.clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}/store`);
    await dispatch('notificationclick', click('https://malo.mx/'));
    expect(self.clients.openWindow).toHaveBeenCalledTimes(1);
  });
});
