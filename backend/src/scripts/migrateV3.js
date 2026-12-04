// Migración de los datos de Bookia V2 a V3 (research V3-R5): crea los índices nuevos y da por
// confirmado el correo de las cuentas anteriores a V3, que no tienen el campo email_verified_at.
// Las cuentas nuevas lo tienen a null, así que repetirla no las toca. Por defecto solo simula.
// Uso: npm run migrate:v3 [-- --apply]. Solo con autorización expresa y después de una copia.
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import * as models from '../models/index.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';

const LEGACY_USERS = { email_verified_at: { $exists: false } };

/** Cuenta lo que haría la migración sin escribir nada. */
export async function planMigration() {
  const indexes = {};
  for (const [name, model] of Object.entries(models)) {
    const { toDrop, toCreate } = await model.diffIndexes();
    if (toDrop.length || toCreate.length) indexes[name] = { toDrop, toCreate: toCreate.length };
  }
  return { indexes, users: await models.User.collection.countDocuments(LEGACY_USERS) };
}

export async function applyMigration() {
  for (const model of Object.values(models)) await model.syncIndexes();
  const { modifiedCount } = await models.User.collection.updateMany(LEGACY_USERS, [
    { $set: { email_verified_at: { $ifNull: ['$created_at', '$$NOW'] } } },
  ]);
  return { users: modifiedCount };
}

async function main() {
  const apply = process.argv.includes('--apply');
  if (ENV.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('migrate:v3 no se ejecuta con NODE_ENV=production sin --force');
  }
  await connectDb(undefined, { autoSync: false });
  console.info(`Conectado a ${describeConnection()} · modo: ${apply ? 'apply' : 'simulación'}`);
  console.info(JSON.stringify(apply ? await applyMigration() : await planMigration(), null, 2));
  if (!apply) console.info('Simulación: no se ha escrito nada. Usa --apply para migrar.');
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`migrate:v3 ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
