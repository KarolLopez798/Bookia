// Configuración de Vitest: pruebas en serie contra un replica set en memoria (research R13)
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 180000,
    fileParallelism: false,
    // Valores solo para pruebas: la URI real se sustituye por la del replica set en memoria
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/bookia_test_placeholder',
      JWT_SECRET: 'secreto-de-pruebas-que-no-se-usa-fuera-de-vitest',
      BCRYPT_ROUNDS: '10',
      AUTH_RATE_LIMIT_MAX: '1000',
      CURRENCY: 'MXN',
    },
    coverage: {
      provider: 'v8',
      include: ['src/{controllers,services,middlewares,utils,jobs}/**'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
