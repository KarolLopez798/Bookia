// Cuentas de DEMOSTRACIÓN de M3 (T054): un lector, una librería con propietario y un lector con
// una solicitud pendiente. Solo se crean si existe DEMO_PASSWORD (nunca hay contraseñas en el
// código) y son idempotentes: se buscan por correo y la tienda solo se asigna si no tiene dueño.
// Una cuenta que ya exista con ese correo y otro rol no se toca ni se usa (revisión de M3, B2).
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { Store } from '../models/Store.js';
import { StoreApplication } from '../models/StoreApplication.js';
import { User } from '../models/User.js';
import { PASSWORD_RULE } from './seed.js';

// Dominio reservado .test: estos correos no pueden pertenecer a nadie
export const DEMO_ACCOUNTS = {
  reader: { name: 'Lectora Demo', email: 'lectora.demo@bookia.test', role: 'user' },
  store: { name: 'Librería Demo (cuenta)', email: 'libreria.demo@bookia.test', role: 'store' },
  applicant: { name: 'Solicitante Demo', email: 'solicitante.demo@bookia.test', role: 'user' },
};
export const DEMO_OWNED_STORE = 'Librería Diamante';

const DEMO_APPLICATION = {
  store_name: 'Librería Demo Nueva',
  address: 'Dirección de ejemplo 9, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–S 10:00–19:00',
  phone: '776 000 0000',
  message: 'Solicitud de demostración',
};

export const wrongRoleNote = ({ email, role }) =>
  `${email} ya existe con otro rol (se esperaba ${role}): no se usa`;

/**
 * Cuenta de demostración con su rol esperado: la existente o una nueva. Devuelve null si el correo
 * ya es de una cuenta con otro rol (por ejemplo, la librería demo que volvió a ser lectora al
 * retirarse su tienda, o un administrador).
 */
export async function findDemoAccount(account) {
  const existing = await User.findOne({ email: account.email });
  return existing?.role === account.role ? existing : null;
}

async function findOrCreateUser(account, passwordHash, counter, notes) {
  const existing = await User.findOne({ email: account.email });
  if (existing) {
    if (existing.role === account.role) return existing;
    notes.push(wrongRoleNote(account));
    return null;
  }
  counter.created += 1;
  const { name, email, role } = account;
  return User.create({
    name,
    email,
    role,
    password_hash: passwordHash,
    email_verified_at: new Date(),
  });
}

/** Asigna la tienda demo a la cuenta de librería si aún no tiene ninguna. */
async function assignDemoStore(storeUser, notes) {
  if (await Store.exists({ owner_user_id: storeUser._id })) return;
  const updated = await Store.updateOne(
    { name: DEMO_OWNED_STORE, owner_user_id: null },
    { $set: { owner_user_id: storeUser._id } },
  );
  if (updated.modifiedCount === 0) {
    notes.push(
      `«${DEMO_OWNED_STORE}» ya tiene otro propietario: la cuenta de librería queda sin tienda`,
    );
  }
}

/**
 * Crea las cuentas de demostración. Devuelve un texto con lo que ha hecho; `counter.created`
 * suma los registros nuevos.
 */
export async function seedDemoAccounts(password, counter) {
  if (!password) return 'DEMO_PASSWORD vacía: no se crean cuentas de demostración';
  if (!PASSWORD_RULE.test(password)) {
    return 'DEMO_PASSWORD necesita al menos 8 caracteres con letras y números: no se crean cuentas';
  }
  const hash = await bcrypt.hash(password, ENV.BCRYPT_ROUNDS);
  const notes = [];

  await findOrCreateUser(DEMO_ACCOUNTS.reader, hash, counter, notes);

  // La tienda solo se asigna a una cuenta que sea de verdad de librería (B2)
  const storeUser = await findOrCreateUser(DEMO_ACCOUNTS.store, hash, counter, notes);
  if (storeUser) await assignDemoStore(storeUser, notes);

  const applicant = await findOrCreateUser(DEMO_ACCOUNTS.applicant, hash, counter, notes);
  if (applicant && !(await StoreApplication.exists({ user_id: applicant._id }))) {
    await StoreApplication.create({ ...DEMO_APPLICATION, user_id: applicant._id });
    counter.created += 1;
  }
  const ready = `Cuentas de demostración listas: ${Object.values(DEMO_ACCOUNTS)
    .map((account) => account.email)
    .join(', ')}`;
  return [ready, ...notes].join('. ');
}
