// Punto de entrada: conecta con MongoDB, arranca la API y la cierra de forma controlada
import { ENV } from './config/env.js';
import { connectDb, describeConnection, disconnectDb } from './config/db.js';
import { createApp } from './app.js';
import { startExpirationJob } from './jobs/expireReservations.js';
import { describeDbError } from './utils/dbErrors.js';

async function start() {
  try {
    await connectDb();
  } catch (error) {
    console.error(`No se pudo conectar a MongoDB: ${describeDbError(error)}`);
    process.exit(1);
  }
  console.info(`MongoDB conectado (${describeConnection()})`);
  // Vencimiento automático de reservas (research V2-R8)
  const expirationJob = startExpirationJob();

  const server = createApp().listen(ENV.PORT, () => {
    console.info(`API de Bookia escuchando en http://localhost:${ENV.PORT}/api`);
  });

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.info(`${signal} recibido: cerrando el servidor…`);
    expirationJob.stop();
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
