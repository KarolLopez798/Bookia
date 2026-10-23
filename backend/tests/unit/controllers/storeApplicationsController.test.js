// storeApplicationsController con el modelo y los servicios mockeados (principio VI; T042)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/StoreApplication.js', () => ({
  StoreApplication: { exists: vi.fn(), create: vi.fn(), find: vi.fn() },
}));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/storeLifecycleService.js', () => ({
  approveApplication: vi.fn(),
  rejectApplication: vi.fn(),
}));

const { StoreApplication } = await import('../../../src/models/StoreApplication.js');
const lifecycle = await import('../../../src/services/storeLifecycleService.js');
const controller = await import('../../../src/controllers/storeApplicationsController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};
const application = (overrides = {}) => ({
  _id: 'a1',
  store_name: 'La Esquina',
  address: 'Centro',
  opening_hours: 'L–V',
  phone: '776',
  status: 'pending',
  created_at: new Date('2026-10-22'),
  ...overrides,
});

beforeEach(() => vi.clearAllMocks());

describe('createApplication', () => {
  it('responde 409 APPLICATION_PENDING si ya hay una pendiente', async () => {
    StoreApplication.exists.mockResolvedValue({ _id: 'a0' });
    const req = { user: { _id: 'u1' }, validated: { body: { store_name: 'X' } } };
    await expect(controller.createApplication(req, mockRes())).rejects.toMatchObject({
      status: 409,
      code: 'APPLICATION_PENDING',
    });
    expect(StoreApplication.create).not.toHaveBeenCalled();
  });

  it('crea la solicitud siempre a nombre del usuario de la sesión', async () => {
    StoreApplication.exists.mockResolvedValue(null);
    StoreApplication.create.mockResolvedValue(application());
    const res = mockRes();
    const req = { user: { _id: 'u1' }, validated: { body: { store_name: 'La Esquina' } } };
    await controller.createApplication(req, res);
    expect(StoreApplication.create).toHaveBeenCalledWith({
      store_name: 'La Esquina',
      user_id: 'u1',
    });
    expect(res.status).toHaveBeenCalledWith(201);
    expect(res.json.mock.calls[0][0]).toMatchObject({
      id: 'a1',
      status: 'pending',
      store_id: null,
    });
  });
});

describe('listMyApplications', () => {
  it('filtra por el usuario de la sesión y ordena de la más reciente a la más antigua', async () => {
    const sort = vi.fn(() => ({ lean: async () => [application({ status: 'rejected' })] }));
    StoreApplication.find.mockReturnValue({ sort });
    const res = mockRes();
    await controller.listMyApplications({ user: { _id: 'u1' } }, res);
    expect(StoreApplication.find).toHaveBeenCalledWith({ user_id: 'u1' });
    expect(sort).toHaveBeenCalledWith({ created_at: -1 });
    expect(res.json.mock.calls[0][0][0]).toMatchObject({ status: 'rejected' });
  });
});

describe('approve y reject', () => {
  it('delegan en el servicio con el administrador de la sesión', async () => {
    lifecycle.approveApplication.mockResolvedValue(
      application({ status: 'approved', store_id: 's1' }),
    );
    lifecycle.rejectApplication.mockResolvedValue(
      application({ status: 'rejected', rejection_reason: 'No' }),
    );
    const res = mockRes();
    await controller.approve({ user: { _id: 'admin' }, validated: { params: { id: 'a1' } } }, res);
    expect(lifecycle.approveApplication).toHaveBeenCalledWith('a1', 'admin', 'session');
    expect(res.json.mock.calls[0][0]).toMatchObject({ status: 'approved', store_id: 's1' });

    await controller.reject(
      { user: { _id: 'admin' }, validated: { params: { id: 'a1' }, body: { reason: 'No' } } },
      res,
    );
    expect(lifecycle.rejectApplication).toHaveBeenCalledWith('a1', 'No', 'admin', 'session');
    expect(res.json.mock.calls[1][0]).toMatchObject({ status: 'rejected', rejection_reason: 'No' });
  });
});
