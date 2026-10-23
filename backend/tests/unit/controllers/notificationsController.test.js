// notificationsController con el modelo y la paginación mockeados (principio VI; T061)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/Notification.js', () => ({
  Notification: {
    countDocuments: vi.fn(),
    exists: vi.fn(),
    updateOne: vi.fn(),
    updateMany: vi.fn(),
  },
}));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));

const { Notification } = await import('../../../src/models/Notification.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const controller = await import('../../../src/controllers/notificationsController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const user = { _id: 'u1' };

beforeEach(() => vi.clearAllMocks());

describe('notificationsController', () => {
  it('lista solo las de la sesión, de la más reciente a la más antigua', async () => {
    const created = new Date('2026-10-22');
    paginate.mockResolvedValue({
      items: [
        {
          _id: 'n1',
          user_id: 'u1',
          type: 'reservation_accepted',
          message: 'Aceptada',
          link: '/me/reservations',
          read_at: null,
          created_at: created,
          entity_type: 'reservation',
        },
      ],
      page: 1,
      limit: 20,
      total: 1,
      total_pages: 1,
    });
    const res = mockRes();
    await controller.listNotifications({ user, validated: { query: { page: 1, limit: 20 } } }, res);
    expect(paginate.mock.calls[0][1]).toEqual({ user_id: 'u1' });
    expect(paginate.mock.calls[0][2].sort).toEqual({ created_at: -1, _id: -1 });
    expect(res.json.mock.calls[0][0].items).toEqual([
      {
        id: 'n1',
        type: 'reservation_accepted',
        message: 'Aceptada',
        link: '/me/reservations',
        read_at: null,
        created_at: created,
      },
    ]);
  });

  it('cuenta las no leídas de la sesión', async () => {
    Notification.countDocuments.mockResolvedValue(3);
    const res = mockRes();
    await controller.unreadCount({ user }, res);
    expect(Notification.countDocuments).toHaveBeenCalledWith({ user_id: 'u1', read_at: null });
    expect(res.json).toHaveBeenCalledWith({ count: 3 });
  });

  it('marcar como leída responde 404 si no es de la sesión y no cambia la fecha ya leída', async () => {
    Notification.exists.mockResolvedValue(null);
    await expect(
      controller.markRead({ user, validated: { params: { id: 'n9' } } }, mockRes()),
    ).rejects.toMatchObject({ status: 404 });
    expect(Notification.exists).toHaveBeenCalledWith({ _id: 'n9', user_id: 'u1' });
    expect(Notification.updateOne).not.toHaveBeenCalled();

    Notification.exists.mockResolvedValue({ _id: 'n1' });
    const res = mockRes();
    await controller.markRead({ user, validated: { params: { id: 'n1' } } }, res);
    expect(Notification.updateOne.mock.calls[0][0]).toEqual({ _id: 'n1', read_at: null });
    expect(res.status).toHaveBeenCalledWith(204);
  });

  it('marcar todas afecta solo a las no leídas de la sesión', async () => {
    const res = mockRes();
    await controller.markAllRead({ user }, res);
    expect(Notification.updateMany.mock.calls[0][0]).toEqual({ user_id: 'u1', read_at: null });
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
