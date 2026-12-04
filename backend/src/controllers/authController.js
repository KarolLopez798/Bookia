// Registro de lectores, inicio y cierre de sesión con bloqueo por intentos fallidos (FR-001 a FR-004)
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { ENV } from '../config/env.js';
import { User, toUserMe } from '../models/User.js';
import { requestAccountMail } from '../services/accountTokenService.js';
import { runInTransaction } from '../services/transaction.js';
import { asSystem } from '../security/requestContext.js';
import { loadUserMe } from '../utils/userMe.js';
import { HttpError } from '../utils/httpError.js';
import { clearSessionCookie, setSessionCookie } from '../utils/sessionCookie.js';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

const INVALID_CREDENTIALS = () =>
  new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');

// Hash ficticio para comparar aunque el correo no exista e igualar los tiempos (FR-003)
let dummyHashPromise;
export const getDummyHash = () => {
  dummyHashPromise ??= bcrypt.hash('bookia-dummy-password', ENV.BCRYPT_ROUNDS);
  return dummyHashPromise;
};

/** Suma un fallo de forma atómica y bloquea la cuenta al llegar al máximo (research V2-R3). */
async function registerFailedLogin(userId) {
  const updated = await User.findOneAndUpdate(
    { _id: userId },
    { $inc: { failed_login_count: 1 } },
    { new: true, projection: { failed_login_count: 1 } },
  );
  if (updated && updated.failed_login_count >= MAX_FAILED_LOGINS) {
    // sanitizeFilter (config/db.js) exige marcar como confiables los operadores del servidor
    await User.updateOne(
      { _id: userId, failed_login_count: mongoose.trusted({ $gte: MAX_FAILED_LOGINS }) },
      { $set: { locked_until: new Date(Date.now() + LOCK_DURATION_MS), failed_login_count: 0 } },
    );
  }
}

// Registrarse e iniciar sesión buscan o crean una cuenta cuando todavía no hay identidad
export const register = asSystem('registro', async (req, res) => {
  const { name, email, password } = req.validated.body;
  const password_hash = await bcrypt.hash(password, ENV.BCRYPT_ROUNDS);
  // El rol siempre es lector, sea cual sea el contenido de la petición (FR-001)
  const user = await runInTransaction(async (session) => {
    const [created] = await User.create([{ name, email, password_hash, role: 'user' }], {
      session,
    });
    // V3: el correo con el enlace para confirmar la dirección (FR-012)
    await requestAccountMail(created._id, 'email_verification', session);
    return created;
  });
  setSessionCookie(res, user);
  res.status(201).json(toUserMe(user));
});

export const login = asSystem('inicio de sesión', async (req, res) => {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+password_hash');
  const locked = Boolean(user?.locked_until && user.locked_until > new Date());
  // Una cuenta bloqueada o inexistente se compara contra el hash ficticio para no revelar nada
  const hash = user && !locked ? user.password_hash : await getDummyHash();
  const matches = await bcrypt.compare(password, hash);

  if (!user || locked || user.status !== 'active') throw INVALID_CREDENTIALS();
  if (!matches) {
    await registerFailedLogin(user._id);
    throw INVALID_CREDENTIALS();
  }
  if (user.failed_login_count > 0 || user.locked_until) {
    await User.updateOne(
      { _id: user._id },
      { $set: { failed_login_count: 0, locked_until: null } },
    );
  }
  setSessionCookie(res, user);
  res.json(await loadUserMe(user));
});

export function logout(_req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export async function me(req, res) {
  res.json(await loadUserMe(req.user));
}
