// Configuración de Vitest: pruebas en serie contra un replica set en memoria (research R13)
import { defineConfig } from 'vitest/config';
import { generateVapidKeys } from './src/services/push/vapid.js';

// Claves de usar y tirar para las pruebas de los avisos push
const vapid = generateVapidKeys();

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
      MAIL_TRANSPORT: 'memory',
      APP_BASE_URL: 'https://bookia.test',
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      VAPID_SUBJECT: 'mailto:pruebas@bookia.test',
      CRON_SECRET: 'clave-del-repaso-diario-solo-para-pruebas',
    },
    coverage: {
      provider: 'v8',
      include: ['src/{controllers,services,middlewares,utils,jobs}/**'],
      thresholds: { lines: 70, functions: 70, branches: 70, statements: 70 },
    },
  },
});
