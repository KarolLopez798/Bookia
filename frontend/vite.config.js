// Configuración de Vite y Vitest para la SPA (plan.md § Estructura, research R2 y R13)
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import {
  DEFAULT_COVER_HOSTS,
  cspString,
  parseCoverHosts,
} from '../backend/src/utils/contentSecurityPolicy.js';

// COVER_HOSTS se lee del mismo backend/.env que usa la API (o del entorno del proceso)
const BACKEND_DIR = fileURLToPath(new URL('../backend', import.meta.url));

/**
 * T108: inyecta la Content Security Policy en el index.html compilado. Solo al compilar: en
 * desarrollo, la recarga en caliente de Vite usa scripts en línea que una CSP estricta bloquearía.
 */
function contentSecurityPolicy() {
  return {
    name: 'bookia-content-security-policy',
    apply: 'build',
    transformIndexHtml(_html, { server }) {
      if (server) return [];
      const env = loadEnv('production', BACKEND_DIR, 'COVER_HOSTS');
      const hosts = parseCoverHosts(
        process.env.COVER_HOSTS || env.COVER_HOSTS || DEFAULT_COVER_HOSTS,
      );
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: cspString(hosts) },
          injectTo: 'head-prepend',
        },
      ];
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), contentSecurityPolicy()],
  server: {
    port: 5173,
    // Mismo origen para la SPA y la API: la cookie sameSite=strict viaja sin CORS (research R3)
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./tests/setup.js'],
    coverage: {
      provider: 'v8',
      include: ['src/{hooks,services,utils}/**'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
