// Servicios de reservas, notificaciones y suspensión de librerías (T069, T072)
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiRequest = vi.hoisted(() => vi.fn());
vi.mock('../../src/services/apiClient.js', () => ({ apiRequest }));

const reservationsService = await import('../../src/services/reservationsService.js');
const notificationsService = await import('../../src/services/notificationsService.js');
const storesService = await import('../../src/services/storesService.js');

describe('servicios de reservas y notificaciones (M4)', () => {
  beforeEach(() => {
    apiRequest.mockReset();
  });

  it('reservationsService usa las rutas del lector y las de la librería de la sesión', async () => {
    await reservationsService.createReservation({ book_id: 'b1', store_id: 's1' });
    await reservationsService.listMyReservations({ status: 'pending', page: 2 });
    await reservationsService.cancelMyReservation('r 1');
    await reservationsService.listStoreReservations({ page: 1 });
    await reservationsService.acceptReservation('r1');
    await reservationsService.rejectReservation('r1', 'Sin ejemplares');
    await reservationsService.rejectReservation('r1');
    await reservationsService.cancelStoreReservation('r1', 'Se perdió');
    await reservationsService.pickupReservation('r1');
    expect(apiRequest.mock.calls).toEqual([
      ['/reservations', { method: 'POST', body: { book_id: 'b1', store_id: 's1' } }],
      ['/reservations/mine', { query: { status: 'pending', page: 2 } }],
      ['/reservations/r%201/cancel', { method: 'POST' }],
      ['/myStore/reservations', { query: { status: undefined, page: 1 } }],
      ['/myStore/reservations/r1/accept', { method: 'POST' }],
      ['/myStore/reservations/r1/reject', { method: 'POST', body: { note: 'Sin ejemplares' } }],
      ['/myStore/reservations/r1/reject', { method: 'POST', body: {} }],
      ['/myStore/reservations/r1/cancel', { method: 'POST', body: { note: 'Se perdió' } }],
      ['/myStore/reservations/r1/pickup', { method: 'POST' }],
    ]);
  });

  it('notificationsService lista, cuenta y marca como leídas', async () => {
    await notificationsService.listNotifications({ page: 2 });
    await notificationsService.getUnreadCount();
    await notificationsService.markNotificationRead('n1');
    await notificationsService.markAllNotificationsRead();
    expect(apiRequest.mock.calls).toEqual([
      ['/notifications', { query: { page: 2 } }],
      ['/notifications/unreadCount'],
      ['/notifications/n1/read', { method: 'POST' }],
      ['/notifications/readAll', { method: 'POST' }],
    ]);
  });

  it('storesService suspende con motivo y activa', async () => {
    await storesService.suspendStore('s1', 'Revisión');
    await storesService.activateStore('s1');
    expect(apiRequest.mock.calls).toEqual([
      ['/stores/s1/suspend', { method: 'POST', body: { reason: 'Revisión' } }],
      ['/stores/s1/activate', { method: 'POST' }],
    ]);
  });
});
