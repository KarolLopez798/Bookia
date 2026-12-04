// Orígenes desde los que un navegador puede usar la API (V3, FR-037; research V3-R12)

// npm run dev y la vista previa de la compilación
const DEVELOPMENT_ORIGINS = ['http://localhost:5173', 'http://localhost:4173'];

/** «https://a.mx, https://b.mx» → lista de orígenes. Solo esquema, dominio y puerto. */
export function parseOrigins(text = '') {
  return text
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const origin = URL.canParse(item) ? new URL(item).origin : null;
      if (!/^https?:/.test(item) || origin !== item) {
        throw new Error(`CORS_ORIGIN: «${item}» no es un origen como https://bookia.mx`);
      }
      return origin;
    });
}

export function allowedOrigins({ NODE_ENV, APP_BASE_URL, CORS_ORIGIN }) {
  const development = NODE_ENV === 'development' ? DEVELOPMENT_ORIGINS : [];
  return [...new Set([new URL(APP_BASE_URL).origin, ...CORS_ORIGIN, ...development])];
}
