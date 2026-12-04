// Recuperación de la contraseña por correo (V3, FR-010 y FR-011; research V3-R5)
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { PushSubscription } from '../models/PushSubscription.js';
import { User } from '../models/User.js';
import { checkToken, consumeToken, requestAccountMail } from '../services/accountTokenService.js';
import { record } from '../services/auditService.js';
import { runInTransaction } from '../services/transaction.js';
import { asSystem } from '../security/requestContext.js';
import { runInBackground } from '../utils/background.js';
import { HttpError } from '../utils/httpError.js';

const PURPOSE = 'password_reset';
const REQUESTED_MESSAGE =
  'Si hay una cuenta con ese correo, te llegará un enlace para elegir una contraseña nueva';

/**
 * Responde lo mismo, y antes de mirar si la cuenta existe, para no revelar quién está registrado
 * ni por el texto ni por el tiempo de respuesta.
 */
export const requestReset = asSystem('pedir recuperación', async (req, res) => {
  res.status(202).json({ message: REQUESTED_MESSAGE });
  await runInBackground('No se pudo preparar el correo de recuperación:', async () => {
    const user = await User.findOne({ email: req.validated.body.email, status: 'active' });
    if (user) await requestAccountMail(user._id, PURPOSE);
  });
});

export async function checkReset(req, res) {
  await checkToken(req.validated.params.token, PURPOSE);
  res.json({ valid: true });
}

/** Cambia la contraseña, cierra todas las sesiones y da el correo por confirmado. */
export const resetPassword = asSystem('cambiar contraseña con enlace', async (req, res) => {
  const { token } = req.validated.params;
  await checkToken(token, PURPOSE);
  const password_hash = await bcrypt.hash(req.validated.body.password, ENV.BCRYPT_ROUNDS);
  await runInTransaction(async (session) => {
    const userId = await consumeToken(token, PURPOSE, session);
    const user = await User.findOne({ _id: userId, status: 'active' }).session(session);
    if (!user) throw new HttpError(410, 'TOKEN_INVALID', 'El enlace no es válido');
    await User.updateOne(
      { _id: user._id },
      {
        $set: {
          password_hash,
          failed_login_count: 0,
          locked_until: null,
          email_verified_at: user.email_verified_at ?? new Date(),
        },
        $inc: { token_version: 1 },
      },
      { session },
    );
    await PushSubscription.deleteMany({ user_id: user._id }, { session });
    await record(
      {
        userId: user._id,
        action: 'password_change',
        entityType: 'user',
        entityId: user._id,
        entityLabel: user.email,
      },
      session,
    );
  });
  res.status(204).end();
});
