// profileController con User, bcrypt y la auditoría mockeados (principio VI; T013)
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('bcrypt', () => ({ default: { hash: vi.fn(async () => 'nuevo-hash'), compare: vi.fn() } }));
vi.mock('../../../src/models/User.js', () => ({
  User: { findById: vi.fn(), findByIdAndUpdate: vi.fn() },
  toUserMe: (user) => ({ id: String(user._id), name: user.name }),
}));
vi.mock('../../../src/models/Review.js', () => ({ Review: { updateMany: vi.fn() } }));
vi.mock('../../../src/services/transaction.js', () => ({
  runInTransaction: (fn) => fn('session'),
}));
vi.mock('../../../src/services/auditService.js', () => ({ record: vi.fn() }));
vi.mock('../../../src/utils/sessionCookie.js', () => ({ setSessionCookie: vi.fn() }));

const bcrypt = (await import('bcrypt')).default;
const { User } = await import('../../../src/models/User.js');
const { Review } = await import('../../../src/models/Review.js');
const { record } = await import('../../../src/services/auditService.js');
const { setSessionCookie } = await import('../../../src/utils/sessionCookie.js');
const { changePassword, updateProfile } =
  await import('../../../src/controllers/profileController.js');

const mockRes = () => {
  const res = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  res.end = vi.fn(() => res);
  return res;
};
const passwordReq = {
  user: { _id: 'u1' },
  validated: { body: { current_password: 'Actual123', new_password: 'Nueva1234' } },
};

beforeEach(() => vi.clearAllMocks());

describe('updateProfile', () => {
  it('actualiza solo la cuenta de la sesión', async () => {
    User.findByIdAndUpdate.mockResolvedValue({ _id: 'u1', name: 'Nuevo' });
    const res = mockRes();
    await updateProfile({ user: { _id: 'u1' }, validated: { body: { name: 'Nuevo' } } }, res);
    expect(User.findByIdAndUpdate.mock.calls[0][0]).toBe('u1');
    expect(User.findByIdAndUpdate.mock.calls[0][1]).toEqual({ $set: { name: 'Nuevo' } });
    expect(res.json).toHaveBeenCalledWith({ id: 'u1', name: 'Nuevo' });
  });

  it('actualiza el nombre de sus reseñas en la misma transacción (M5)', async () => {
    User.findByIdAndUpdate.mockResolvedValue({ _id: 'u1', name: 'Nuevo' });
    await updateProfile({ user: { _id: 'u1' }, validated: { body: { name: 'Nuevo' } } }, mockRes());
    expect(User.findByIdAndUpdate.mock.calls[0][2]).toMatchObject({ session: 'session' });
    expect(Review.updateMany).toHaveBeenCalledWith(
      { user_id: 'u1' },
      { $set: { author_name: 'Nuevo' } },
      { session: 'session' },
    );
  });
});

describe('changePassword', () => {
  it('rechaza una contraseña actual incorrecta sin tocar nada', async () => {
    User.findById.mockReturnValue({ select: async () => ({ _id: 'u1', password_hash: 'h' }) });
    bcrypt.compare.mockResolvedValue(false);
    await expect(changePassword(passwordReq, mockRes())).rejects.toMatchObject({
      status: 400,
      code: 'INVALID_PASSWORD',
    });
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('guarda el hash nuevo, incrementa token_version, audita y renueva la cookie', async () => {
    User.findById.mockReturnValue({
      select: async () => ({ _id: 'u1', email: 'a@b.dev', password_hash: 'h' }),
    });
    bcrypt.compare.mockResolvedValue(true);
    const updated = { _id: 'u1', token_version: 1 };
    User.findByIdAndUpdate.mockResolvedValue(updated);
    const res = mockRes();
    await changePassword(passwordReq, res);

    expect(User.findByIdAndUpdate.mock.calls[0][1]).toEqual({
      $set: { password_hash: 'nuevo-hash' },
      $inc: { token_version: 1 },
    });
    expect(record.mock.calls[0][0]).toMatchObject({
      action: 'password_change',
      entityType: 'user',
    });
    expect(record.mock.calls[0][0]).not.toHaveProperty('before');
    expect(setSessionCookie).toHaveBeenCalledWith(res, updated);
    expect(res.status).toHaveBeenCalledWith(204);
  });
});
