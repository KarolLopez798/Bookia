// Perfil propio: nombre visible y contraseña (FR-006). Siempre actúa sobre la cuenta de la sesión
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { Review } from '../models/Review.js';
import { User } from '../models/User.js';
import { loadUserMe } from '../utils/userMe.js';
import { record } from '../services/auditService.js';
import { runInTransaction } from '../services/transaction.js';
import { HttpError } from '../utils/httpError.js';
import { setSessionCookie } from '../utils/sessionCookie.js';

export async function updateProfile(req, res) {
  const { name } = req.validated.body;
  const user = await runInTransaction(async (session) => {
    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { name } },
      { new: true, runValidators: true, session },
    );
    // Las reseñas guardan una copia del nombre visible de su autor (data-model.md § Review)
    await Review.updateMany(
      { user_id: req.user._id },
      { $set: { author_name: name } },
      { session },
    );
    return updated;
  });
  res.json(await loadUserMe(user));
}

export async function changePassword(req, res) {
  const { current_password, new_password } = req.validated.body;
  const current = await User.findById(req.user._id).select('+password_hash');
  if (!(await bcrypt.compare(current_password, current.password_hash))) {
    // 400 y no 401: la sesión sigue siendo válida y el error es de un campo del formulario
    throw new HttpError(400, 'INVALID_PASSWORD', 'La contraseña actual no es correcta', [
      { field: 'current_password', message: 'La contraseña actual no es correcta' },
    ]);
  }
  const password_hash = await bcrypt.hash(new_password, ENV.BCRYPT_ROUNDS);

  const user = await runInTransaction(async (session) => {
    // Incrementar token_version invalida todas las sesiones abiertas de la cuenta (V2-R2)
    const updated = await User.findByIdAndUpdate(
      current._id,
      { $set: { password_hash }, $inc: { token_version: 1 } },
      { new: true, session },
    );
    await record(
      {
        userId: current._id,
        action: 'password_change',
        entityType: 'user',
        entityId: current._id,
        entityLabel: current.email,
      },
      session,
    );
    return updated;
  });

  // La sesión actual sigue activa con una cookie de la nueva versión
  setSessionCookie(res, user);
  res.status(204).end();
}
