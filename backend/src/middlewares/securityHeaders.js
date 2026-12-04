// Cabeceras de seguridad de la página y de la API (V3, FR-039; research V3-R13)
import helmet from 'helmet';
import { ENV } from '../config/env.js';
import { cspDirectives } from '../utils/contentSecurityPolicy.js';

const YEAR_SECONDS = 365 * 24 * 60 * 60;
// Bookia no usa ninguna de estas funciones del navegador
const DISABLED_FEATURES = [
  'accelerometer',
  'camera',
  'display-capture',
  'geolocation',
  'gyroscope',
  'magnetometer',
  'microphone',
  'payment',
  'usb',
];
const PERMISSIONS_POLICY = DISABLED_FEATURES.map((feature) => `${feature}=()`).join(', ');

export const securityHeaders = [
  helmet({
    contentSecurityPolicy: { directives: cspDirectives(ENV.COVER_HOSTS) },
    strictTransportSecurity: { maxAge: YEAR_SECONDS, includeSubDomains: true },
    frameguard: { action: 'deny' },
    // Los enlaces de recuperación llevan el token en la dirección: no se revela a ningún sitio
    referrerPolicy: { policy: 'no-referrer' },
  }),
  function permissionsPolicy(_req, res, next) {
    res.set('Permissions-Policy', PERMISSIONS_POLICY);
    next();
  },
];

/** Las respuestas de la API no se guardan en cachés; GET /covers/:id fija la suya después. */
export function noStore(_req, res, next) {
  res.set('Cache-Control', 'no-store');
  next();
}
