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

export function signSessionToken(userId) {
  return jwt.sign({ sub: String(userId) }, ENV.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: '24h',
  });
}

/** Devuelve el id del usuario del token o null si no es válido o ha caducado. */
export function verifySessionToken(token) {
  try {
    const payload = jwt.verify(token, ENV.JWT_SECRET, { algorithms: ['HS256'] });
    return typeof payload.sub === 'string' ? payload.sub : null;
  } catch {
    return null;
  }
}

export function setSessionCookie(res, userId) {
  res.cookie(SESSION_COOKIE, signSessionToken(userId), {
    ...COOKIE_OPTIONS,
    maxAge: SESSION_TTL_MS,
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE, COOKIE_OPTIONS);
}
