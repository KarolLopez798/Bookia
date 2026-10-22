// Validación de las peticiones de autenticación y registro (FR-001)
import { z } from 'zod';
import './common.js';

export const PASSWORD_POLICY_MESSAGE =
  'La contraseña debe tener al menos 8 caracteres, con letras y números';

/** Política de contraseñas: al menos 8 caracteres e incluir al menos una letra y un número. */
export const passwordSchema = z
  .string()
  .max(200, 'La contraseña no puede superar 200 caracteres')
  .refine(
    (value) => value.length >= 8 && /[A-Za-z]/.test(value) && /[0-9]/.test(value),
    PASSWORD_POLICY_MESSAGE,
  );

export const loginSchema = z.strictObject({
  email: z.email('Correo no válido').trim().toLowerCase(),
  password: z.string().min(1, 'La contraseña es obligatoria').max(200),
});

// Estricto: un campo `role` (o cualquier otro) se rechaza; el rol lo decide el servidor
export const registerSchema = z.strictObject({
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(100),
  email: z.email('Correo no válido').trim().toLowerCase(),
  password: passwordSchema,
});
