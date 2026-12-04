// Gestión de usuarios del administrador (V3, FR-001 a FR-005 y FR-023 a FR-025)
import { User } from '../models/User.js';
import {
  deactivateUser,
  deactivationImpact,
  grantAdmin,
  reactivateUser,
  revokeAdmin,
} from '../services/userAdminService.js';
import { runInTransaction } from '../services/transaction.js';
import { accentInsensitiveRegExp } from '../utils/escapeRegExp.js';
import { normalizeSearch } from '../utils/normalizeSearch.js';
import { paginate } from '../utils/pagination.js';

const toAdminUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: user.role,
  status: user.status,
  email_verified: Boolean(user.email_verified_at),
  created_at: user.created_at,
});

/** GET /admin/users: de la cuenta más reciente a la más antigua. */
export async function listUsers(req, res) {
  const { q, role, status, page, limit } = req.validated.query;
  const filter = {};
  if (role) filter.role = role;
  if (status) filter.status = status;
  const term = normalizeSearch(q);
  if (term) {
    const pattern = accentInsensitiveRegExp(term);
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const result = await paginate(User, filter, { sort: { created_at: -1, _id: -1 }, page, limit });
  res.json({ ...result, items: result.items.map(toAdminUser) });
}

export async function getDeactivationImpact(req, res) {
  res.json(await deactivationImpact(req.validated.params.id));
}

export async function deactivate(req, res) {
  const { reason } = req.validated.body;
  const user = await runInTransaction((session) =>
    deactivateUser(req.validated.params.id, { reason, actorId: req.user._id }, session),
  );
  res.json(toAdminUser(user));
}

/** Controlador de un cambio sin cuerpo: reactivar, o dar y quitar el rol de administrador. */
const change = (operation) => async (req, res) => {
  const user = await runInTransaction((session) =>
    operation(req.validated.params.id, req.user._id, session),
  );
  res.json(toAdminUser(user));
};

export const reactivate = change(reactivateUser);
export const grant = change(grantAdmin);
export const revoke = change(revokeAdmin);
