// Gestión de usuarios (/admin/users; V3, FR-001 a FR-005 y FR-023): búsqueda, filtros por rol y
// estado en la URL, desactivar o reactivar cuentas, y nombrar o retirar administradores. Por debajo
// de 1024 px, tarjetas en lugar de tabla (H9)
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { SearchBar } from '../../components/SearchBar.jsx';
import { Toast } from '../../components/Toast.jsx';
import {
  CELL,
  ROLE_LABELS,
  STATUS_LABELS,
  UserCard,
  UserRow,
} from '../../components/UserListItems.jsx';
import { UserRoleDialog } from '../../components/UserRoleDialog.jsx';
import { UserStatusDialog } from '../../components/UserStatusDialog.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useAuth } from '../../hooks/useAuth.js';
import { WIDE_QUERY, useMediaQuery } from '../../hooks/useMediaQuery.js';
import { useToast } from '../../hooks/useToast.js';
import { listUsers } from '../../services/usersService.js';

const HEADERS = ['Nombre', 'Correo', 'Rol', 'Estado', 'Alta', 'Acciones'];

function FilterSelect({ label, all, options, value, onChange }) {
  return (
    <label className="flex flex-[1_1_180px] flex-col gap-1.5 text-sm font-semibold">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="field field-search font-normal"
      >
        <option value="">{all}</option>
        {Object.entries(options).map(([code, text]) => (
          <option key={code} value={code}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AdminUsersPage() {
  const { user: me } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const role = searchParams.get('role') ?? '';
  const status = searchParams.get('status') ?? '';
  const fetchPage = useCallback(
    ({ q, page }) => listUsers({ q, page, role: role || undefined, status: status || undefined }),
    [role, status],
  );
  const { q, page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const wide = useMediaQuery(WIDE_QUERY);
  const toast = useToast();
  // {user, what: 'status' | 'role'} con el diálogo abierto
  const [changing, setChanging] = useState(null);

  // Cambiar la búsqueda o un filtro conserva los demás y vuelve a la primera página
  const setParam = useCallback(
    (name, value) =>
      setSearchParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          next.delete('page');
          return next;
        },
        { replace: true },
      ),
    [setSearchParams],
  );
  const search = useCallback((term) => setParam('q', term), [setParam]);

  const filtered = Boolean(q || role || status);
  const actionProps = (user) => ({
    user,
    isSelf: user.id === me?.id,
    onChangeStatus: () => setChanging({ user, what: 'status' }),
    onChangeRole: () => setChanging({ user, what: 'role' }),
  });
  const dialogProps = (what) => ({
    user: changing?.what === what ? changing.user : null,
    onClose: () => setChanging(null),
    onDone: (message) => {
      setChanging(null);
      toast.show(message);
      reload();
    },
  });

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[40px] leading-tight font-medium">Usuarios</h1>
        {data && (
          <p role="status" className="text-muted">
            {data.total} {data.total === 1 ? 'cuenta' : 'cuentas'}
          </p>
        )}
      </div>
      <search aria-label="Buscar cuentas" className="flex flex-wrap items-end gap-3">
        <SearchBar
          value={q}
          onSearch={search}
          label="Buscar por nombre o correo"
          placeholder="Ej. Ana, ana@correo.com…"
        />
        <FilterSelect
          label="Rol"
          all="Todos los roles"
          options={ROLE_LABELS}
          value={role}
          onChange={(value) => setParam('role', value)}
        />
        <FilterSelect
          label="Estado"
          all="Todos los estados"
          options={STATUS_LABELS}
          value={status}
          onChange={(value) => setParam('status', value)}
        />
      </search>

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading && !data ? (
        <p role="status" className="text-muted">
          Cargando cuentas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Ninguna cuenta coincide"
          action={
            filtered && (
              <button
                type="button"
                onClick={() => setSearchParams({}, { replace: true })}
                className="btn btn-secondary"
              >
                Limpiar filtros
              </button>
            )
          }
        />
      ) : (
        <>
          {wide ? (
            <div className="overflow-x-auto rounded-md border border-line bg-white">
              <table className="w-full border-collapse text-[15px]">
                <thead>
                  <tr className="bg-table-head text-left">
                    {HEADERS.map((header) => (
                      <th key={header} scope="col" className={`${CELL} font-bold`}>
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((user) => (
                    <UserRow key={user.id} {...actionProps(user)} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ul aria-label="Cuentas" className="grid gap-3 sm:grid-cols-2">
              {data.items.map((user) => (
                <UserCard key={user.id} {...actionProps(user)} />
              ))}
            </ul>
          )}
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <UserStatusDialog {...dialogProps('status')} />
      <UserRoleDialog {...dialogProps('role')} />
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
