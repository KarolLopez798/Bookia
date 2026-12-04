// Entorno de validación en memoria (M7, T101 y T102; decisión del usuario del 2026-10-25): arranca
// un replica set de MongoDB en memoria, ejecuta seed y seed:demo y levanta la API y la SPA.
// No toca Atlas: todas las variables sensibles se fijan aquí con valores de prueba generados al
// arrancar, y dotenv no sobrescribe una variable que ya existe, así que backend/.env no se usa
// para ellas. Los datos desaparecen al parar el proceso (Ctrl+C). Uso: npm run dev:memory
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DB_NAME = 'bookia_dev_memory';
// La caché de binarios del proyecto, la misma que usan las pruebas: si se lanza desde otra carpeta
// (npm --prefix), mongodb-memory-server la buscaría allí y descargaría otro binario
process.env.MONGOMS_DOWNLOAD_DIR ??= path.join(
  ROOT,
  'node_modules',
  '.cache',
  'mongodb-memory-server',
);
const { MongoMemoryReplSet } = await import('mongodb-memory-server');
const { generateVapidKeys } = await import('../backend/src/services/push/vapid.js');

/** Contraseña de prueba con letras y números (la política del registro). */
const testPassword = () => `Demo${randomBytes(6).toString('hex')}9`;

const children = new Set();

function run(command, args, env, { wait = true } = {}) {
  const child = spawn(command, args, { cwd: ROOT, env, stdio: 'inherit' });
  children.add(child);
  if (!wait) return child;
  return new Promise((resolve, reject) => {
    child.on('exit', (code) => {
      children.delete(child);
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(args.at(-1))} terminó con el código ${code}`));
    });
  });
}

async function main() {
  // npm_execpath (la CLI de npm) solo existe al lanzarlo con npm run
  const npmCli = process.env.npm_execpath;
  if (!npmCli) throw new Error('Lánzalo con: npm run dev:memory');
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: 'wiredTiger' },
  });
  const password = process.env.DEV_MEMORY_PASSWORD || testPassword();
  const vapid = generateVapidKeys();
  const env = {
    ...process.env,
    NODE_ENV: 'development',
    // La API siempre en el 3000, que es adonde apunta el proxy de Vite (5173)
    PORT: '3000',
    MONGODB_URI: replSet.getUri(DB_NAME),
    JWT_SECRET: randomBytes(48).toString('hex'),
    BCRYPT_ROUNDS: '10',
    // La validación manual cambia de cuenta muchas veces: el límite por IP de /api/auth (429) no
    // debe cortarla. El bloqueo de una cuenta tras 5 fallos (FR-004) es otra regla y no cambia
    AUTH_RATE_LIMIT_MAX: '200',
    // V3: los correos se escriben en esta consola y push usa claves de usar y tirar
    APP_BASE_URL: 'http://localhost:5173',
    MAIL_TRANSPORT: 'console',
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
    VAPID_SUBJECT: 'mailto:demo@bookia.test',
    OUTBOUND_INTERVAL_MS: '3000',
    ADMIN_NAME: 'Administración Demo',
    ADMIN_EMAIL: 'admin.demo@bookia.test',
    ADMIN_PASSWORD: password,
    DEMO_PASSWORD: password,
  };
  const stop = async () => {
    for (const child of children) child.kill();
    await replSet.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);

  await run(process.execPath, [path.join('backend', 'src', 'scripts', 'seed.js')], env);
  await run(process.execPath, [path.join('backend', 'src', 'scripts', 'seedDemo.js')], env);
  console.info(
    [
      '',
      `Base en memoria lista: ${env.MONGODB_URI}`,
      `Cuentas de prueba, todas con la contraseña ${password}:`,
      '  admin.demo@bookia.test (administración)',
      '  lectora.demo@bookia.test (lectora)',
      '  libreria.demo@bookia.test (librería)',
      '  solicitante.demo@bookia.test (lector con una solicitud pendiente)',
      'API en http://localhost:3000 y SPA en http://localhost:5173. Ctrl+C para parar.',
      '',
    ].join('\n'),
  );
  run(process.execPath, [path.join('backend', 'src', 'server.js')], env, { wait: false });
  run(process.execPath, [npmCli, 'run', 'dev', '-w', 'frontend'], env, { wait: false });
}

main().catch((error) => {
  console.error(error.message);
  for (const child of children) child.kill();
  process.exit(1);
});
