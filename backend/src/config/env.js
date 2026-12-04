// Carga y valida las variables de entorno una sola vez (principio II: secretos solo vía dotenv)
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';
import { isVapidPrivateKey, isVapidPublicKey } from '../services/push/vapid.js';
import { DEFAULT_COVER_HOSTS, parseCoverHosts } from '../utils/contentSecurityPolicy.js';
import { allowedOrigins, parseOrigins } from '../utils/origins.js';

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
  // V3: otros orígenes que pueden usar la API, separados por comas. El de APP_BASE_URL ya cuenta
  CORS_ORIGIN: z
    .string()
    .default('')
    .transform((value, ctx) => {
      try {
        return parseOrigins(value);
      } catch (error) {
        ctx.addIssue({ code: 'custom', message: error.message });
        return z.NEVER;
      }
    }),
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
  // V3: dirección pública de la SPA, para los enlaces de los correos y como origen permitido
  APP_BASE_URL: z
    .url({ protocol: /^https?$/, error: 'APP_BASE_URL debe ser una dirección http(s)' })
    .default('http://localhost:5173'),
  // V3: correo (research V3-R2). Sin valor: consola en desarrollo y desactivado en producción
  MAIL_TRANSPORT: z.enum(['brevo', 'console', 'memory', 'none']).optional(),
  BREVO_API_KEY: z.string().optional(),
  MAIL_FROM: z.email('MAIL_FROM debe ser un correo').optional(),
  // V3: avisos push (npm run vapid:keys). Sin claves, quedan desactivados
  VAPID_PUBLIC_KEY: z
    .string()
    .refine(isVapidPublicKey, 'VAPID_PUBLIC_KEY no es una clave pública válida')
    .optional(),
  VAPID_PRIVATE_KEY: z
    .string()
    .refine(isVapidPrivateKey, 'VAPID_PRIVATE_KEY no es una clave privada válida')
    .optional(),
  VAPID_SUBJECT: z
    .string()
    .regex(/^(mailto:|https:\/\/)/, 'VAPID_SUBJECT debe empezar por mailto: o https://')
    .optional(),
  OUTBOUND_INTERVAL_MS: intWithDefault(30000, 1000),
  // V3: clave del programador de Vercel para GET /cron/daily. Sin ella, la ruta no existe
  CRON_SECRET: z.string().min(16, 'CRON_SECRET debe tener al menos 16 caracteres').optional(),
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

/** Reglas entre variables de los avisos externos (V3). */
function checkChannels(env, ctx) {
  const issue = (message) => ctx.addIssue({ code: 'custom', message });
  if (env.MAIL_TRANSPORT === 'brevo' && !(env.BREVO_API_KEY && env.MAIL_FROM)) {
    issue('MAIL_TRANSPORT=brevo necesita BREVO_API_KEY y MAIL_FROM');
  }
  // La consola escribiría en los registros del servidor los enlaces para cambiar contraseñas
  if (env.NODE_ENV === 'production' && ['console', 'memory'].includes(env.MAIL_TRANSPORT)) {
    issue('En producción, MAIL_TRANSPORT solo puede ser brevo o none');
  }
  const vapid = [env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT].filter(Boolean);
  if (vapid.length > 0 && vapid.length < 3) {
    issue('VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY y VAPID_SUBJECT van juntas');
  }
}

/** En producción, Bookia solo arranca si se sabe desde qué dirección https se usa (V3, FR-037). */
function checkOrigins(env, ctx) {
  if (env.NODE_ENV !== 'production') return;
  const origins = [env.APP_BASE_URL, ...env.CORS_ORIGIN];
  if (!origins.every((origin) => origin.startsWith('https://'))) {
    ctx.addIssue({
      code: 'custom',
      message: 'En producción, APP_BASE_URL es obligatoria y todos los orígenes deben ser https',
    });
  }
}

const parsed = envSchema.superRefine(checkChannels).superRefine(checkOrigins).safeParse(rawEnv);

if (!parsed.success) {
  const problems = parsed.error.issues.map((issue) => `  - ${issue.message}`).join('\n');
  console.error(
    `Configuración no válida. Revisa backend/.env (plantilla: backend/.env.example):\n${problems}`,
  );
  process.exit(1);
}

const { PICKUP_TTL_DAYS, DEFAULT_PICKUP_DAYS, ...settings } = parsed.data;
const pickupDays = DEFAULT_PICKUP_DAYS ?? PICKUP_TTL_DAYS ?? 3;
const defaultTransport = settings.NODE_ENV === 'production' ? 'none' : 'console';

// PICKUP_TTL_DAYS se conserva con el mismo valor mientras GET /config lo siga publicando
export const ENV = Object.freeze({
  ...settings,
  ALLOWED_ORIGINS: allowedOrigins(settings),
  MAIL_TRANSPORT: settings.MAIL_TRANSPORT ?? defaultTransport,
  DEFAULT_PICKUP_DAYS: pickupDays,
  PICKUP_TTL_DAYS: pickupDays,
});
