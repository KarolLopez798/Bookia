// adminUsersController con modelos y servicios mockeados (principio VI; V3 T002)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../src/models/User.js', () => ({ User: {} }));
vi.mock('../../../src/utils/pagination.js', () => ({ paginate: vi.fn() }));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/userAdminService.js', () => ({
  deactivationImpact: vi.fn(),
  deactivateUser: vi.fn(),
  grantAdmin: vi.fn(),
  reactivateUser: vi.fn(),
  revokeAdmin: vi.fn(),
}));

const { User } = await import('../../../src/models/User.js');
const { paginate } = await import('../../../src/utils/pagination.js');
const service = await import('../../../src/services/userAdminService.js');
const controller = await import('../../../src/controllers/adminUsersController.js');

const ID = '64b000000000000000000001';
const USER = {
  _id: ID,
  name: 'Ana',
  email: 'ana@prueba.dev',
  role: 'user',
  status: 'active',
  created_at: new Date('2026-12-02T10:00:00Z'),
  password_hash: 'secreto',
  token_version: 3,
};
const PUBLIC_USER = {
  id: ID,
  name: 'Ana',
  email: 'ana@prueba.dev',
  role: 'user',
  status: 'active',
  email_verified: false,
  created_at: USER.created_at,
};
const mockRes = () => ({ json: vi.fn() });

beforeEach(() => vi.clearAllMocks());

describe('listUsers', () => {
  it('sin filtros consulta todas y no expone campos internos', async () => {
    paginate.mockResolvedValue({ items: [USER], page: 1, limit: 20, total: 1, total_pages: 1 });
    const res = mockRes();
    await controller.listUsers({ validated: { query: { page: 1, limit: 20 } } }, res);
    expect(paginate.mock.calls[0][0]).toBe(User);
    expect(paginate.mock.calls[0][1]).toEqual({});
    expect(res.json.mock.calls[0][0].items).toEqual([PUBLIC_USER]);
  });

  it('combina el rol, el estado y la búsqueda sin tildes', async () => {
    paginate.mockResolvedValue({ items: [] });
    const query = { q: 'José', role: 'user', status: 'disabled', page: 1, limit: 20 };
    await controller.listUsers({ validated: { query } }, mockRes());
    const filter = paginate.mock.calls[0][1];
    expect(filter).toMatchObject({ role: 'user', status: 'disabled' });
    expect(filter.$or[0].name.test('JOSE luis')).toBe(true);
    expect(filter.$or[1].email.test('otro@prueba.dev')).toBe(false);
  });
});

describe('desactivar y reactivar', () => {
  it('pasan el actor, el motivo y la sesión al servicio', async () => {
    service.deactivateUser.mockResolvedValue({ ...USER, status: 'disabled' });
    service.reactivateUser.mockResolvedValue(USER);
    const req = {
      user: { _id: 'admin' },
      validated: { params: { id: ID }, body: { reason: 'Spam' } },
    };
    const res = mockRes();
    await controller.deactivate(req, res);
    expect(service.deactivateUser).toHaveBeenCalledWith(
      ID,
      { reason: 'Spam', actorId: 'admin' },
      'session',
    );
    expect(res.json).toHaveBeenCalledWith({ ...PUBLIC_USER, status: 'disabled' });
    await controller.reactivate(req, res);
    expect(service.reactivateUser).toHaveBeenCalledWith(ID, 'admin', 'session');
  });

  it('el impacto se devuelve tal cual', async () => {
    const impact = { active_reservations: 0, pending_application: false, store: null };
    service.deactivationImpact.mockResolvedValue(impact);
    const res = mockRes();
    await controller.getDeactivationImpact({ validated: { params: { id: ID } } }, res);
    expect(res.json).toHaveBeenCalledWith(impact);
  });
});
