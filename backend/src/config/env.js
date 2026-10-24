// Carga y valida las variables de entorno una sola vez (principio II: secretos solo vía dotenv)
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { DEFAULT_COVER_HOSTS, parseCoverHosts } from '../utils/contentSecurityPolicy.js';

// El .env vive en backend/, independientemente del directorio desde el que se lance el proceso
const ENV_FILE = fileURLToPath(new URL('../../.env', import.meta.url));
dotenv.config({ path: ENV_FILE, quiet: true });

const intWithDefault = (value, min = 0) => z.coerce.number().int().min(min).default(value);

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  MONGODB_URI: z
    .string({ error: 'Falta MONGODB_URI' })
    .regex(/^mongodb(\+srv)?:\/\//, 'MONGODB_URI debe empezar por mongodb:// o mongodb+srv://')
    .refine((uri) => !/[<>]/.test(uri), 'MONGODB_URI todavía contiene marcadores <...>'),
  JWT_SECRET: z
    .string({ error: 'Falta JWT_SECRET' })
    .min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  BCRYPT_ROUNDS: intWithDefault(12, 10),
  PORT: intWithDefault(3000, 1),
  CORS_ORIGIN: z.string().optional(),
  CURRENCY: z
    .string()
    .regex(/^[A-Z]{3}$/, 'CURRENCY debe ser un código ISO 4217')
    .default('MXN'),
  MAX_ACTIVE_RESERVATIONS: intWithDefault(5, 1),
  PENDING_TTL_DAYS: intWithDefault(7),
  // Obsoleto desde V2: se mantiene como alias de DEFAULT_PICKUP_DAYS para los .env de V1
  PICKUP_TTL_DAYS: z.coerce.number().int().min(1).max(14).optional(),
  DEFAULT_PICKUP_DAYS: z.coerce.number().int().min(1).max(14).optional(),
  MIN_TOP_RATED_USERS: intWithDefault(5, 1),
  NOTIFICATION_POLL_MS: intWithDefault(60000, 10000),
  EXPIRATION_INTERVAL_MS: intWithDefault(60000, 1000),
  AUTH_RATE_LIMIT_MAX: intWithDefault(20, 1),
  // Dominios de portadas permitidos, separados por comas (T108): CSP y validación de cover_url
  COVER_HOSTS: z
    .string()
    .default(DEFAULT_COVER_HOSTS)
    .transform((value, ctx) => {
      try {
        return parseCoverHosts(value);
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: error.message });
        return z.NEVER;
      }
    }),
});

// Las variables vacías del .env se tratan como ausentes para que se apliquen los valores por defecto
const rawEnv = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => value !== undefined && value.trim() !== ''),
);

const parsed = envSchema.safeParse(rawEnv);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `  - ${issue.message}`).join('\n');
  console.error(
    `Configuración no válida. Revisa backend/.env (plantilla: backend/.env.example):\n${problems}`,
  );
  process.exit(1);
}

const { PICKUP_TTL_DAYS, DEFAULT_PICKUP_DAYS, ...settings } = parsed.data;
const pickupDays = DEFAULT_PICKUP_DAYS ?? PICKUP_TTL_DAYS ?? 3;

// PICKUP_TTL_DAYS se conserva con el mismo valor mientras GET /config lo siga publicando
export const ENV = Object.freeze({
  ...settings,
  DEFAULT_PICKUP_DAYS: pickupDays,
  PICKUP_TTL_DAYS: pickupDays,
});
