// Verificación del correo de la cuenta (V3, FR-012; research V3-R5)
import { User } from '../models/User.js';
import {
  consumeToken,
  findTokenOwner,
  requestAccountMail,
} from '../services/accountTokenService.js';
import { runInTransaction } from '../services/transaction.js';
import { asSystem } from '../security/requestContext.js';
import { HttpError } from '../utils/httpError.js';

const PURPOSE = 'email_verification';

/** Abrir el enlace otra vez, o dos veces a la vez, no es un error si la cuenta ya se confirmó. */
async function isAlreadyVerified(token) {
  const userId = await findTokenOwner(token, PURPOSE);
  const user = userId && (await User.findById(userId, { email_verified_at: 1 }).lean());
  return Boolean(user?.email_verified_at);
}

// El enlace identifica la cuenta, haya o no una sesión abierta (puede ser la de otra persona)
export const verifyEmail = asSystem('confirmar correo con enlace', async (req, res) => {
  const { token } = req.validated.params;
  try {
    await runInTransaction(async (session) => {
      const userId = await consumeToken(token, PURPOSE, session);
      await User.updateOne(
        { _id: userId },
        { $set: { email_verified_at: new Date() } },
        { session },
      );
    });
  } catch (error) {
    if (error.code !== 'TOKEN_INVALID' || !(await isAlreadyVerified(token))) throw error;
  }
  res.json({ email_verified: true });
});

export async function resendVerification(req, res) {
  if (req.user.email_verified_at) {
    throw new HttpError(409, 'ALREADY_VERIFIED', 'Tu correo ya está confirmado');
  }
  if (!(await requestAccountMail(req.user._id, PURPOSE))) {
    throw new HttpError(
      429,
      'TOO_MANY_REQUESTS',
      'Ya te enviamos varios correos. Mira también en spam o prueba dentro de una hora',
    );
  }
  res.status(202).json({ message: `Te enviamos un correo a ${req.user.email}` });
}
