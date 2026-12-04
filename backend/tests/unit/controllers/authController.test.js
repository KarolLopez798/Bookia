// authController con User y bcrypt mockeados (principio VI; T013)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('bcrypt', () => ({ default: { hash: vi.fn(async () => 'hash'), compare: vi.fn() } }));
vi.mock('../../../src/models/User.js', () => ({
  User: { findOne: vi.fn(), findOneAndUpdate: vi.fn(), updateOne: vi.fn(), create: vi.fn() },
  toUserMe: (user) => ({ id: String(user._id), role: user.role }),
}));
vi.mock('../../../src/utils/sessionCookie.js', () => ({
  setSessionCookie: vi.fn(),
  clearSessionCookie: vi.fn(),
}));

vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/accountTokenService.js', () => ({ requestAccountMail: vi.fn() }));

const bcrypt = (await import('bcrypt')).default;
const { requestAccountMail } = await import('../../../src/services/accountTokenService.js');
const { User } = await import('../../../src/models/User.js');
const { setSessionCookie } = await import('../../../src/utils/sessionCookie.js');
const { login, register, MAX_FAILED_LOGINS } =
  await import('../../../src/controllers/authController.js');

const select = (value) => ({ select: async () => value });
const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
};
const loginReq = { validated: { body: { email: 'a@b.dev', password: 'Clave1234' } } };

beforeEach(() => vi.clearAllMocks());

describe('register', () => {
  it('crea siempre un lector aunque el cuerpo traiga otro rol', async () => {
    User.create.mockResolvedValue([{ _id: 'u1', role: 'user' }]);
    const res = mockRes();
    await register(
      { validated: { body: { name: 'A', email: 'a@b.dev', password: 'x', role: 'admin' } } },
      res,
    );
    const [[fields]] = User.create.mock.calls[0];
    expect(fields).toMatchObject({ role: 'user' });
    expect(fields).not.toHaveProperty('password');
    expect(requestAccountMail).toHaveBeenCalledWith('u1', 'email_verification', 'session');
    expect(res.status).toHaveBeenCalledWith(201);
    expect(setSessionCookie).toHaveBeenCalledOnce();
  });
});

describe('login', () => {
  it('compara contra el hash ficticio si el correo no existe', async () => {
    User.findOne.mockReturnValue(select(null));
    bcrypt.compare.mockResolvedValue(false);
    await expect(login(loginReq, mockRes())).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(bcrypt.compare).toHaveBeenCalledWith('Clave1234', 'hash');
  });

  it('una cuenta bloqueada no compara su contraseña real y no suma fallos', async () => {
    const user = {
      _id: 'u1',
      password_hash: 'real',
      status: 'active',
      locked_until: new Date(Date.now() + 60000),
    };
    User.findOne.mockReturnValue(select(user));
    bcrypt.compare.mockResolvedValue(true);
    await expect(login(loginReq, mockRes())).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(bcrypt.compare).not.toHaveBeenCalledWith('Clave1234', 'real');
    expect(User.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('suma el fallo y bloquea al llegar al máximo', async () => {
    User.findOne.mockReturnValue(select({ _id: 'u1', password_hash: 'real', status: 'active' }));
    bcrypt.compare.mockResolvedValue(false);
    User.findOneAndUpdate.mockResolvedValue({ failed_login_count: MAX_FAILED_LOGINS });
    await expect(login(loginReq, mockRes())).rejects.toMatchObject({ status: 401 });
    expect(User.findOneAndUpdate.mock.calls[0][1]).toEqual({ $inc: { failed_login_count: 1 } });
    const [filter, update] = User.updateOne.mock.calls[0];
    expect(filter.failed_login_count).toMatchObject({ $gte: MAX_FAILED_LOGINS });
    expect(update.$set.failed_login_count).toBe(0);
    expect(update.$set.locked_until).toBeInstanceOf(Date);
  });

  it('un acierto reinicia el contador y abre la sesión', async () => {
    const user = { _id: 'u1', password_hash: 'real', status: 'active', failed_login_count: 2 };
    User.findOne.mockReturnValue(select(user));
    bcrypt.compare.mockResolvedValue(true);
    const res = mockRes();
    await login(loginReq, res);
    expect(User.updateOne).toHaveBeenCalledWith(
      { _id: 'u1' },
      { $set: { failed_login_count: 0, locked_until: null } },
    );
    expect(setSessionCookie).toHaveBeenCalledWith(res, user);
  });

  it('una cuenta desactivada recibe el mismo error genérico', async () => {
    User.findOne.mockReturnValue(select({ _id: 'u1', password_hash: 'r', status: 'disabled' }));
    bcrypt.compare.mockResolvedValue(true);
    await expect(login(loginReq, mockRes())).rejects.toMatchObject({
      code: 'INVALID_CREDENTIALS',
    });
    expect(setSessionCookie).not.toHaveBeenCalled();
  });
});
