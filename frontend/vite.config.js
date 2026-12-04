// Configuración de Vite y Vitest para la SPA (plan.md § Estructura, research R2 y R13)

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';

import { defineConfig } from 'vitest/config';

// La Content Security Policy la envía Express como cabecera al servir la compilación (V3-R13)
export default defineConfig({
  plugins: [react(), tailwindcss()],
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
