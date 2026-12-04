// Conexión única a MongoDB reutilizada durante toda la vida del proceso (principio IV)
import mongoose from 'mongoose';
import { ENV } from './env.js';

// Segunda barrera contra inyección de operadores: los filtros con claves `$` se envuelven en `$eq`
// salvo que el código los marque explícitamente con mongoose.trusted() (principio II, research R5)
mongoose.set('sanitizeFilter', true);
mongoose.set('strictQuery', true);

let listenersAttached = false;

function attachListeners() {
  if (listenersAttached) return;
  listenersAttached = true;
  mongoose.connection.on('disconnected', () => console.warn('MongoDB: conexión perdida'));
  mongoose.connection.on('reconnected', () => console.info('MongoDB: reconectado'));
  mongoose.connection.on('error', (error) => console.error('MongoDB: error de conexión', error));
}

/**
 * Abre la conexión si todavía no existe. Devuelve la conexión de Mongoose.
 * La URI se puede sobrescribir en las pruebas (base de datos en memoria). Con `autoSync`, Mongoose
 * crea al conectar las colecciones y los índices que falten: los scripts que simulan lo desactivan,
 * porque eso ya es escribir.
 */
export async function connectDb(
  uri = ENV.MONGODB_URI,
  { autoSync = ENV.NODE_ENV !== 'production', maxPoolSize = 100 } = {},
) {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  attachListeners();
  await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000,
    // En producción los índices se crean con `npm run seed` (syncIndexes), no al arrancar
    autoIndex: autoSync,
    autoCreate: autoSync,
    maxPoolSize,
  });
  return mongoose.connection;
}

/** Cierra la conexión de forma controlada. */
export async function disconnectDb() {
  if (mongoose.connection.readyState === 0) return;
  await mongoose.disconnect();
}

/** Describe el servidor sin exponer credenciales (útil para los mensajes de arranque). */
export function describeConnection() {
  const { host, name } = mongoose.connection;
  return `${host ?? 'desconocido'}/${name ?? ''}`;
}
