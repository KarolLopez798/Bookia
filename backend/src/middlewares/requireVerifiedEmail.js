// Exige el correo confirmado para reservar, reseñar, reportar y solicitar una librería (V3, FR-013).
// Va después de authenticate y requireRole
import { isEmailConfirmed } from '../utils/emailConfirmed.js';
import { HttpError } from '../utils/httpError.js';

export function requireVerifiedEmail(req, _res, next) {
  if (!isEmailConfirmed(req.user)) {
    throw new HttpError(
      403,
      'EMAIL_NOT_VERIFIED',
      'Confirma tu correo para hacer esto. Puedes pedir que te lo reenviemos desde tu perfil',
    );
  }
  next();
}
