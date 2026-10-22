// Rol de librería y versión de sesión en el token (research V2-R1 y V2-R2; T004)
import jwt from 'jsonwebtoken';
import { describe, expect, it, vi } from 'vitest';
import { ENV } from '../../src/config/env.js';
import { requireRole } from '../../src/middlewares/requireRole.js';
import { signSessionToken, verifySessionToken } from '../../src/utils/sessionCookie.js';

const USER_ID = '0123456789abcdef01234567';

describe('requireRole con el rol store', () => {
  it('deja pasar solo a las cuentas de librería', () => {
    const next = vi.fn();
    requireRole('store')({ user: { role: 'store' } }, {}, next);
    expect(next).toHaveBeenCalledOnce();
    for (const role of ['user', 'admin']) {
      expect(() => requireRole('store')({ user: { role } }, {}, vi.fn())).toThrow(
        expect.objectContaining({ status: 403, code: 'FORBIDDEN' }),
      );
    }
  });
});

describe('versión de sesión en el token', () => {
  it('firma el id y la versión del usuario', () => {
    const token = signSessionToken({ _id: USER_ID, token_version: 3 });
    expect(verifySessionToken(token)).toEqual({ sub: USER_ID, ver: 3 });
  });

  it('un usuario sin token_version firma la versión 0', () => {
    expect(verifySessionToken(signSessionToken({ _id: USER_ID }))).toEqual({
      sub: USER_ID,
      ver: 0,
    });
  });

  it('un token de V1 sin ver cuenta como versión 0', () => {
    const legacy = jwt.sign({ sub: USER_ID }, ENV.JWT_SECRET, { algorithm: 'HS256' });
    expect(verifySessionToken(legacy)).toEqual({ sub: USER_ID, ver: 0 });
  });

  it('rechaza los tokens con otra firma o sin sub', () => {
    const forged = jwt.sign({ sub: USER_ID, ver: 0 }, 'otro-secreto-de-al-menos-32-caracteres!!');
    expect(verifySessionToken(forged)).toBeNull();
    const withoutSub = jwt.sign({ ver: 0 }, ENV.JWT_SECRET, { algorithm: 'HS256' });
    expect(verifySessionToken(withoutSub)).toBeNull();
  });
});
