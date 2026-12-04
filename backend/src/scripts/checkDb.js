// Comprueba la conexión real con MONGODB_URI: ping, replica set (transacciones) y colecciones.
// No muestra credenciales. Uso: npm run db:check
import mongoose from 'mongoose';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import { describeDbError } from '../utils/dbErrors.js';

async function main() {
  const startedAt = Date.now();
  await connectDb(undefined, { autoSync: false });
  const db = mongoose.connection.db;
  await db.admin().command({ ping: 1 });
  console.info(`✔ Conexión correcta con ${describeConnection()} (${Date.now() - startedAt} ms)`);

  const hello = await db.admin().command({ hello: 1 });
  if (hello.setName) {
    console.info(`✔ Replica set "${hello.setName}": las transacciones están disponibles`);
  } else {
    console.warn('✘ El servidor no es un replica set: las escrituras con transacción fallarán');
    process.exitCode = 1;
  }

  const collections = (await db.listCollections({}, { nameOnly: true }).toArray())
    .map(({ name }) => name)
    .sort();
  console.info(
    collections.length
      ? `Colecciones: ${collections.join(', ')}`
      : 'La base de datos está vacía: ejecuta npm run seed',
  );
}

main()
  .catch((error) => {
    console.error(`✘ No se pudo conectar a MongoDB: ${describeDbError(error)}`);
    process.exitCode = 1;
  })
  .finally(disconnectDb);
