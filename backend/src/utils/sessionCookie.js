// Cookie de sesión con el JWT: httpOnly, secure y sameSite strict (principio II, research R3)
import jwt from 'jsonwebtoken';
import { ENV } from '../config/env.js';

export const SESSION_COOKIE = 'bookia_session';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
};

/** Firma el token con el id y la versión de sesión del usuario (research V2-R2). */
export function signSessionToken(user) {
  return jwt.sign({ sub: String(user._id), ver: user.token_version ?? 0 }, ENV.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '24h',
  });
}

/**
 * Devuelve {sub, ver} del token o null si no es válido o ha caducado.
 * Los tokens de V1 no llevan `ver` y cuentan como versión 0.
 */
export function verifySessionToken(token) {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] });
    if (typeof payload.sub !== 'string') return null;
    return { sub: payload.sub, ver: Number.isInteger(payload.ver) ? payload.ver : 0 };
  } catch {
    return null;
  }
}

export function setSessionCookie(res, user) {
  res.cookie(SESSION_COOKIE, signSessionToken(user), {
    ...COOKIE_OPTIONS,
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}
