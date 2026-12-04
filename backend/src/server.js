// Punto de entrada: conecta con MongoDB, arranca la API y la cierra de forma controlada. En
// producción sirve también la SPA compilada (npm run build; V3-R13)
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ENV } from './config/env.js';
import { connectDb, describeConnection, disconnectDb } from './config/db.js';
import { createApp } from './app.js';
import { startExpirationJob } from './jobs/expireReservations.js';
import { startReviewPurgeJob } from './jobs/purgeDeletedReviews.js';
import { startCoverPurgeJob } from './jobs/purgeOrphanCovers.js';
import { startOutboundJob } from './jobs/sendOutboundMessages.js';
import { describeDbError } from './utils/dbErrors.js';

const SPA_DIRECTORY = fileURLToPath(new URL('../../frontend/dist', import.meta.url));

function spaOptions() {
  if (ENV.NODE_ENV !== 'production') return {};
  if (!existsSync(path.join(SPA_DIRECTORY, 'index.html'))) {
    console.error('Falta la SPA compilada: ejecuta npm run build antes de npm start');
    process.exit(1);
  }
  return { spaDirectory: SPA_DIRECTORY };
}

async function start() {
  const options = spaOptions();
  try {
    await connectDb();
  } catch (error) {
    console.error(`No se pudo conectar a MongoDB: ${describeDbError(error)}`);
    process.exit(1);
  }
  console.info(`MongoDB conectado (${describeConnection()})`);
  // Vencimiento de reservas (research V2-R8), avisos externos (V3-R3), portadas sin usar (V3-R7) y
  // texto de las reseñas borradas (V3-R8)
  const jobs = [
    startExpirationJob(),
    startOutboundJob(),
    startCoverPurgeJob(),
    startReviewPurgeJob(),
  ];

  const server = createApp(options).listen(ENV.PORT, () => {
    console.info(`API de Bookia escuchando en http://localhost:${ENV.PORT}/api`);
  });

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.info(`${signal} recibido: cerrando el servidor…`);
    for (const job of jobs) job.stop();
    server.close(async () => {
      await disconnectDb();
      console.info('Conexión a MongoDB cerrada');
      process.exit(0);
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start();
