// Entrada de la API en Vercel (V3-R14): una sola función atiende todas las rutas de /api
process.env.NODE_ENV ??= 'production';
const { createHandler } = await import('../backend/src/serverless.js');

// Mantiene viva la función hasta que termine la promesa, aunque ya se haya respondido. Es lo que usa
// por dentro el paquete @vercel/functions, que así no hace falta instalar
const waitUntil = (promise) =>
  globalThis[Symbol.for('@vercel/request-context')]?.get?.()?.waitUntil?.(promise);

export default createHandler({ waitUntil });
