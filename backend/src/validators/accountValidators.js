// Validación de la recuperación de contraseña y la verificación del correo (V3)
import { z } from 'zod';
import { passwordSchema } from './authValidators.js';

// Un enlace mal copiado no es un error de formato: lo rechaza el servicio con 410
export const tokenParamSchema = z.strictObject({ token: z.string().min(1).max(200) });

export const requestResetSchema = z.strictObject({
  email: z.email('Correo no válido').trim().toLowerCase(),
});

export const resetPasswordSchema = z.strictObject({ password: passwordSchema });
