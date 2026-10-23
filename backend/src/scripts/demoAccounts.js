// Cuentas de DEMOSTRACIÓN de M3 (T054): un lector, una librería con propietario y un lector con
// una solicitud pendiente. Solo se crean si existe DEMO_PASSWORD (nunca hay contraseñas en el
// código) y son idempotentes: se buscan por correo y la tienda solo se asigna si no tiene dueño.
import bcrypt from 'bcrypt';
import { ENV } from '../config/env.js';
import { Store } from '../models/Store.js';
import { StoreApplication } from '../models/StoreApplication.js';
import { User } from '../models/User.js';
import { PASSWORD_RULE } from './seed.js';

// Dominio reservado .test: estos correos no pueden pertenecer a nadie
export const DEMO_ACCOUNTS = {
  reader: { name: 'Lectora Demo', email: 'lectora.demo@bookia.test' },
  store: { name: 'Librería Demo (cuenta)', email: 'libreria.demo@bookia.test' },
  applicant: { name: 'Solicitante Demo', email: 'solicitante.demo@bookia.test' },
};
export const DEMO_OWNED_STORE = 'Librería Demo Centro';

const DEMO_APPLICATION = {
  store_name: 'Librería Demo Nueva',
  address: 'Dirección de ejemplo 9, Centro, 73160 Huauchinango, Pue.',
  opening_hours: 'L–S 10:00–19:00',
  phone: '776 000 0000',
  message: 'Solicitud de demostración',
};

async function findOrCreateUser({ name, email }, role, passwordHash, counter) {
  const existing = await User.findOne({ email });
  if (existing) return existing;
  counter.created += 1;
  return User.create({ name, email, role, password_hash: passwordHash });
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

  await findOrCreateUser(DEMO_ACCOUNTS.reader, 'user', hash, counter);

  const storeUser = await findOrCreateUser(DEMO_ACCOUNTS.store, 'store', hash, counter);
  const owned = await Store.findOne({ owner_user_id: storeUser._id });
  if (!owned) {
    const updated = await Store.updateOne(
      { name: DEMO_OWNED_STORE, owner_user_id: null },
      { $set: { owner_user_id: storeUser._id } },
    );
    if (updated.modifiedCount === 0) {
      return `«${DEMO_OWNED_STORE}» ya tiene otro propietario: la cuenta de librería queda sin tienda`;
    }
  }

  const applicant = await findOrCreateUser(DEMO_ACCOUNTS.applicant, 'user', hash, counter);
  if (!(await StoreApplication.exists({ user_id: applicant._id }))) {
    await StoreApplication.create({ ...DEMO_APPLICATION, user_id: applicant._id });
    counter.created += 1;
  }
  return `Cuentas de demostración listas: ${Object.values(DEMO_ACCOUNTS)
    .map((account) => account.email)
    .join(', ')}`;
}
