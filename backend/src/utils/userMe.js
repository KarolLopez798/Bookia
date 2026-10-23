// UserMe con el establecimiento de las cuentas de librería (contracts/rest-api.md § Autenticación)
import { Store } from '../models/Store.js';
import { toUserMe } from '../models/User.js';

export async function loadUserMe(user) {
  if (user.role !== 'store') return toUserMe(user);
  const store = await Store.findOne({ owner_user_id: user._id }, { name: 1, status: 1 }).lean();
  return toUserMe(user, store);
}
