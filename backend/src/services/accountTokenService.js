// Enlaces de un solo uso por correo (V3, FR-010 a FR-014; research V3-R5)
import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { AccountToken } from '../models/AccountToken.js';
import { OutboundMessage } from '../models/OutboundMessage.js';
import { asSystem } from '../security/requestContext.js';
import { HttpError } from '../utils/httpError.js';
import { isMailEnabled } from './mail/mailService.js';

const HOUR_MS = 60 * 60 * 1000;
export const TOKEN_TTL_MS = { password_reset: HOUR_MS, email_verification: 24 * HOUR_MS };
export const MAX_MAILS_PER_HOUR = 3;

const hashToken = (token) => createHash('sha256').update(String(token)).digest('hex');
const invalidToken = () =>
  new HttpError(410, 'TOKEN_INVALID', 'El enlace no es válido o ya caducó. Pide uno nuevo');

const validFilter = (token, purpose) => ({
  token_hash: hashToken(token),
  purpose,
  used_at: null,
  expires_at: mongoose.trusted({ $gt: new Date() }),
});

/** Crea el enlace en el momento de enviar el correo y anula los anteriores del mismo tipo. */
export async function createToken(userId, purpose) {
  const token = randomBytes(32).toString('base64url');
  await AccountToken.updateMany(
    { user_id: userId, purpose, used_at: null },
    { $set: { used_at: new Date() } },
  );
  await AccountToken.create({
    user_id: userId,
    purpose,
    token_hash: hashToken(token),
    expires_at: new Date(Date.now() + TOKEN_TTL_MS[purpose]),
  });
  return token;
}

/** Comprueba un enlace sin gastarlo; 410 si no vale. */
export const checkToken = asSystem('comprobar enlace', async (token, purpose) => {
  if (!(await AccountToken.exists(validFilter(token, purpose)))) throw invalidToken();
});

/** Gasta el enlace y devuelve de quién es; 410 si no vale. Dos usos a la vez: solo uno lo logra. */
export async function consumeToken(token, purpose, session) {
  const used = await AccountToken.findOneAndUpdate(
    validFilter(token, purpose),
    { $set: { used_at: new Date() } },
    { session },
  );
  if (!used) throw invalidToken();
  return used.user_id;
}

/** Cuenta de un enlace de verificación aunque ya se haya usado (abrirlo dos veces no es un error). */
export async function findTokenOwner(token, purpose) {
  const found = await AccountToken.findOne({ token_hash: hashToken(token), purpose }).lean();
  return found?.user_id ?? null;
}

/**
 * Encola un correo de cuenta con prioridad sobre los avisos. Como mucho 3 por hora y tipo para
 * cada cuenta; devuelve false si se alcanzó el límite o el correo está desactivado.
 */
export const requestAccountMail = asSystem('correo de cuenta', async (userId, purpose, session) => {
  if (!isMailEnabled()) return false;
  const recent = await OutboundMessage.countDocuments({
    user_id: userId,
    kind: purpose,
    created_at: mongoose.trusted({ $gt: new Date(Date.now() - HOUR_MS) }),
  }).session(session ?? null);
  if (recent >= MAX_MAILS_PER_HOUR) return false;
  await OutboundMessage.create(
    [{ channel: 'email', user_id: userId, kind: purpose, priority: 1 }],
    { session },
  );
  return true;
});
