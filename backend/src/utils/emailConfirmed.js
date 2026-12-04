// ¿Cuenta el correo como confirmado? Si el servidor no envía correo, nadie podría confirmarlo, así
// que no se exige (V3, FR-013)
import { isMailEnabled } from '../services/mail/mailService.js';

export const isEmailConfirmed = (user) => Boolean(user.email_verified_at) || !isMailEnabled();
