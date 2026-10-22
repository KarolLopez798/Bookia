// Validación del perfil propio: nombre visible y cambio de contraseña (FR-006)
import { z } from 'zod';
import { passwordSchema } from './authValidators.js';

export const updateProfileSchema = z.strictObject({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
});

export const changePasswordSchema = z.strictObject({
  current_password: z.string().min(1, 'Indica tu contraseña actual').max(200),
  new_password: passwordSchema,
});
