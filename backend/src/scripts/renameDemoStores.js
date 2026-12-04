// Pone el nombre y los datos públicos de librerías reales (DEMO_STORES) a las 4 librerías ficticias
// de una base ya sembrada. Conserva su id, y con él su inventario, sus reservas y su propietario.
// Repetirla no cambia nada. Cada cambio queda en el registro como obra del sistema. Solo simula por
// defecto. Uso: npm run stores:rename [-- --apply]. Con autorización expresa y tras una copia.
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import { Store } from '../models/Store.js';
import { record } from '../services/auditService.js';
import { runInTransaction } from '../services/transaction.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';
import { DEMO_STORES } from './demoData.js';

// En el mismo orden que DEMO_STORES
export const OLD_NAMES = [
  'Librería Demo Centro',
  'Librería Demo Mercado',
  'Papelería y Libros Demo',
  'Kiosco Cultural Demo',
];

/** Devuelve los cambios [antes, después]; solo los escribe con `apply`. */
export async function renameDemoStores({ apply = false } = {}) {
  const changes = [];
  for (const [index, oldName] of OLD_NAMES.entries()) {
    const data = DEMO_STORES[index];
    const store = await Store.findOne({ name: oldName });
    if (!store) continue;
    if (await Store.exists({ name: data.name })) {
      throw new Error(`«${data.name}» ya existe junto a «${oldName}»: revísalo antes de seguir`);
    }
    changes.push([oldName, data.name]);
    if (!apply) continue;
    await runInTransaction(async (session) => {
      const current = await Store.findById(store._id).session(session);
      const before = current.toObject();
      current.set(data);
      await current.save({ session });
      await record(
        {
          userId: null,
          action: 'update',
          entityType: 'store',
          entityId: current._id,
          entityLabel: current.name,
          before,
          after: current,
        },
        session,
      );
    });
  }
  return changes;
}

async function main() {
  const apply = process.argv.includes('--apply');
  if (ENV.NODE_ENV === 'production' && !process.argv.includes('--force')) {
    throw new Error('stores:rename no se ejecuta con NODE_ENV=production sin --force');
  }
  await connectDb(undefined, { autoSync: false });
  console.info(`Conectado a ${describeConnection()} · modo: ${apply ? 'apply' : 'simulación'}`);
  const changes = await renameDemoStores({ apply });
  for (const [before, after] of changes) console.info(`  ${before} → ${after}`);
  console.info(`Librerías ${apply ? 'actualizadas' : 'por actualizar'}: ${changes.length}`);
  if (!apply) console.info('Simulación: no se ha escrito nada. Usa --apply para cambiarlas.');
}

if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`stores:rename ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
