// Inicio y cierre de sesión (autenticación mínima; el registro y el bloqueo llegan con US4)
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { User, toUserMe } from '../models/User.js';
import { HttpError } from '../utils/httpError.js';
import { clearSessionCookie, setSessionCookie } from '../utils/sessionCookie.js';

const INVALID_CREDENTIALS = () =>
  new HttpError(401, 'INVALID_CREDENTIALS', 'Correo o contraseña incorrectos');

// Hash ficticio para comparar aunque el correo no exista e igualar los tiempos (FR-003)
let dummyHashPromise;
const getDummyHash = () => {
  dummyHashPromise ??= bcrypt.hash('bookia-dummy-password', ENV.BCRYPT_ROUNDS);
  return dummyHashPromise;
};

export async function login(req, res) {
  const { email, password } = req.validated.body;
  const user = await User.findOne({ email }).select('+password_hash');
  const hash = user?.password_hash ?? (await getDummyHash());
  const matches = await bcrypt.compare(password, hash);
  if (!user || !matches || user.status !== 'active') throw INVALID_CREDENTIALS();
  setSessionCookie(res, user._id);
  res.json(toUserMe(user));
}

export function logout(_req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export function me(req, res) {
  res.json(toUserMe(req.user));
}
