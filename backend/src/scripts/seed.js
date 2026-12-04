// Seed base e idempotente: índices, géneros y administrador inicial (research R12)
// Se puede ejecutar tantas veces como se quiera: nunca duplica registros.
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { connectDb, describeConnection, disconnectDb } from '../config/db.js';
import * as models from '../models/index.js';
import { describeDbError } from '../utils/dbErrors.js';
import { isMainModule } from '../utils/isMainModule.js';

export const GENRES = [
  ['Novela', 'novela'],
  ['Ciencia ficción', 'ciencia-ficcion'],
  ['Fantasía', 'fantasia'],
  ['Misterio y suspense', 'misterio-y-suspense'],
  ['Romántica', 'romantica'],
  ['Novela histórica', 'novela-historica'],
  ['Poesía', 'poesia'],
  ['Teatro', 'teatro'],
  ['Ensayo', 'ensayo'],
  ['Biografía y memorias', 'biografia-y-memorias'],
  ['Infantil', 'infantil'],
  ['Juvenil', 'juvenil'],
  ['Cómic y novela gráfica', 'comic-y-novela-grafica'],
  ['Autoayuda', 'autoayuda'],
  ['Ciencia y divulgación', 'ciencia-y-divulgacion'],
  ['Historia', 'historia'],
  ['Filosofía', 'filosofia'],
  ['Arte', 'arte'],
  ['Cocina', 'cocina'],
  ['Viajes', 'viajes'],
];

// Misma política que el registro (FR-002); la usan también las cuentas de demostración
export const PASSWORD_RULE = /^(?=.*\p{L})(?=.*\d).{8,}$/u;

export async function syncAllIndexes() {
  for (const model of Object.values(models)) await model.syncIndexes();
}

export async function seedGenres() {
  const result = await models.Genre.bulkWrite(
    GENRES.map(([name, slug]) => ({
      updateOne: { filter: { slug }, update: { $set: { name, slug } }, upsert: true },
    })),
  );
  return result.upsertedCount;
}

/** Crea el administrador inicial si no existe. Devuelve un texto con lo que ha hecho. */
export async function seedAdmin({ name, email, password } = {}) {
  if (!name || !email || !password) {
    return 'ADMIN_NAME, ADMIN_EMAIL o ADMIN_PASSWORD vacíos: no se crea el administrador';
  }
  if (!PASSWORD_RULE.test(password)) {
    return 'ADMIN_PASSWORD necesita al menos 8 caracteres con letras y números: no se crea';
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (await models.User.exists({ email: normalizedEmail })) {
    return `El administrador ${normalizedEmail} ya existe: no se modifica`;
  }
  const password_hash = await bcrypt.hash(password, ENV.BCRYPT_ROUNDS);
  await models.User.create({
    name,
    email: normalizedEmail,
    password_hash,
    role: 'admin',
    // Quien instala Bookia elige este correo: no hace falta confirmarlo (V3)
    email_verified_at: new Date(),
  });
  return `Administrador ${normalizedEmail} creado`;
}

async function main() {
  await connectDb();
  console.info(`Conectado a ${describeConnection()}`);
  await syncAllIndexes();
  console.info('Índices sincronizados');
  const inserted = await seedGenres();
  console.info(`Géneros: ${GENRES.length} en total, ${inserted} nuevos`);
  console.info(
    await seedAdmin({
      name: process.env.ADMIN_NAME,
      email: process.env.ADMIN_EMAIL,
      password: process.env.ADMIN_PASSWORD,
    }),
  );
}

// Solo se ejecuta al lanzarlo como script, no al importarlo desde las pruebas
if (isMainModule(import.meta.url)) {
  main()
    .catch((error) => {
      console.error(`El seed ha fallado: ${describeDbError(error)}`);
      process.exitCode = 1;
    })
    .finally(disconnectDb);
}
