// Validación de las peticiones de autenticación
import { z } from 'zod';
import './common.js';

export const loginSchema = z.strictObject({
  email: z.email('Correo no válido').trim().toLowerCase(),
  password: z.string().min(1, 'La contraseña es obligatoria').max(200),
});
