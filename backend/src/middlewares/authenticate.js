// Carga el usuario de la sesión en cada petición para aplicar al momento cambios de rol o estado
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { identifyUser, runAsSystem } from '../security/requestContext.js';
import { HttpError } from '../utils/httpError.js';
import { SESSION_COOKIE, clearSessionCookie, verifySessionToken } from '../utils/sessionCookie.js';

async function resolveSessionUser(req) {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token) return null;
  const session = verifySessionToken(token);
  if (!session || !mongoose.isObjectIdOrHexString(session.sub)) return null;
  const user = await runAsSystem('cuenta de la sesión', () => User.findById(session.sub));
  if (!user || user.status !== 'active') return null;
  // Un cambio de contraseña incrementa token_version y deja sin validez los tokens anteriores
  return session.ver === (user.token_version ?? 0) ? user : null;
}

export async function authenticate(req, res, next) {
  const user = await resolveSessionUser(req);
  if (!user) {
    clearSessionCookie(res);
    throw new HttpError(401, 'UNAUTHENTICATED', 'Inicia sesión para continuar');
  }
  req.user = user;
  identifyUser(user);
  next();
}

/** Igual que authenticate, pero sin fallar: deja req.user = null si no hay sesión válida. */
export async function optionalAuthenticate(req, _res, next) {
  req.user = await resolveSessionUser(req);
  if (req.user) identifyUser(req.user);
  next();
}
