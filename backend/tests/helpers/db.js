// Base de datos de pruebas: replica set de un nodo en memoria (necesario para transacciones)
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { connectDb, disconnectDb } from '../../src/config/db.js';
import * as models from '../../src/models/index.js';

let replSet;

export async function startDb() {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await connectDb(replSet.getUri('bookia_test'));
  for (const model of Object.values(models)) await model.syncIndexes();
}

/** Vacía todas las colecciones con el driver nativo (audit_logs bloquea los borrados de Mongoose). */
export async function clearDb() {
  for (const model of Object.values(models)) await model.collection.deleteMany({});
}

export async function stopDb() {
  await disconnectDb();
  await replSet?.stop();
}
