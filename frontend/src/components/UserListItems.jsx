// Una cuenta en la gestión de usuarios (V3): fila de la tabla en pantallas anchas y tarjeta por
// debajo de 1024 px, con las mismas acciones
import { formatDateTime } from '../utils/formatDate.js';

export const ROLE_LABELS = { user: 'Lector', store: 'Librería', admin: 'Administración' };
export const STATUS_LABELS = { active: 'Activa', disabled: 'Desactivada' };
export const CELL = 'px-4.5 py-3';

/** Correo de la cuenta y, si hace falta, que está sin confirmar (V3, N3). */
function EmailText({ user }) {
  return (
    <>
      {user.email}
      {user.email_verified === false && <span className="block text-sm">Sin confirmar</span>}
    </>
  );
}

function StatusBadge({ status }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap ${
        status === 'active' ? 'bg-ok-bg text-ok-fg' : 'bg-danger-bg text-danger-fg'
      }`}
    >
      {STATUS_LABELS[status]}
    </span>
  );
}

// Solo un lector activo puede pasar a administrador; una librería, nunca (FR-023)
function roleActionOf({ role, status }) {
  if (role === 'admin') return 'Quitar admin';
  return role === 'user' && status === 'active' ? 'Hacer admin' : null;
}

/** Nadie puede desactivarse ni cambiar su propio rol: en la propia cuenta no hay acciones. */
function UserActions({ user, isSelf, onChangeStatus, onChangeRole }) {
  if (isSelf) return <span className="text-sm text-muted">Tu cuenta</span>;
  const active = user.status === 'active';
  const statusLabel = active ? 'Desactivar' : 'Reactivar';
  const roleLabel = roleActionOf(user);
  return (
    <div className="flex flex-wrap gap-2">
      <button
        type="button"
        onClick={() => onChangeStatus(user)}
        aria-label={`${statusLabel} la cuenta de ${user.name} (${user.email})`}
        className={`btn btn-sm ${active ? 'btn-danger' : 'btn-secondary'}`}
      >
        {statusLabel}
      </button>
      {roleLabel && (
        <button
          type="button"
          onClick={() => onChangeRole(user)}
          aria-label={`${roleLabel} a ${user.name} (${user.email})`}
          className="btn btn-sm btn-secondary"
        >
          {roleLabel}
        </button>
      )}
    </div>
  );
}

export function UserRow({ user, ...actions }) {
  return (
    <tr className="border-t border-line">
      <td className={`${CELL} font-display text-[17px] font-medium wrap-anywhere`}>{user.name}</td>
      <td className={`${CELL} text-muted wrap-anywhere`}>
        <EmailText user={user} />
      </td>
      <td className={CELL}>{ROLE_LABELS[user.role]}</td>
      <td className={CELL}>
        <StatusBadge status={user.status} />
      </td>
      <td className={`${CELL} text-muted`}>{formatDateTime(user.created_at)}</td>
      <td className="px-4.5 py-2">
        <UserActions user={user} {...actions} />
      </td>
    </tr>
  );
}

export function UserCard({ user, ...actions }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-display text-lg leading-tight font-medium wrap-anywhere">
            {user.name}
          </span>
          <span className="text-sm text-muted wrap-anywhere">
            <EmailText user={user} />
          </span>
        </div>
        <StatusBadge status={user.status} />
      </div>
      <p className="text-sm text-muted">
        {ROLE_LABELS[user.role]} · Alta: {formatDateTime(user.created_at)}
      </p>
      <div className="mt-auto flex">
        <UserActions user={user} {...actions} />
      </div>
    </li>
  );
}
