// Registro de acciones (/admin/audit; FR-052 y FR-053, US8 escenario 6; T126 de V1): de la entrada
// más reciente a la más antigua, filtrable por tipo de objeto y solo de lectura. El detalle muestra
// el antes y el después tal como se guardaron (sin campos sensibles)
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { listAuditLogs } from '../../services/auditLogsService.js';
import { ENTITY_TYPE_LABELS, actionLabel, entityTypeLabel } from '../../utils/auditLabels.js';
import { formatDateTime } from '../../utils/formatDate.js';

const Snapshot = ({ title, value }) => (
  <div className="min-w-0 flex-1">
    <p className="text-sm font-bold">{title}</p>
    <pre className="mt-1 max-h-72 overflow-auto rounded-xl bg-paper p-3 text-xs whitespace-pre-wrap">
      {value ? JSON.stringify(value, null, 2) : '—'}
    </pre>
  </div>
);

function AuditEntry({ entry }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-[20px] border border-line bg-white p-4.5">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <strong>{actionLabel(entry.action)}</strong>
        <span className="rounded-full bg-chip px-2.5 py-0.5 text-sm font-bold">
          {entityTypeLabel(entry.entity_type)}
        </span>
        <span className="text-sm text-muted">{formatDateTime(entry.created_at)}</span>
      </p>
      <p className="text-[15px]">{entry.entity_label || entry.entity_id}</p>
      <p className="text-sm text-muted">
        Por {entry.user ? <strong className="text-ink">{entry.user.name}</strong> : 'el sistema'}
      </p>
      {(entry.before || entry.after) && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold text-navy">Ver detalle</summary>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <Snapshot title="Antes" value={entry.before} />
            <Snapshot title="Después" value={entry.after} />
          </div>
        </details>
      )}
    </li>
  );
}

export function AuditLogPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const entityType = searchParams.get('entity_type') ?? '';
  const fetchPage = useCallback(({ page }) => listAuditLogs({ entityType, page }), [entityType]);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Registro de acciones</h1>
      <label className="flex max-w-90 flex-col gap-1.5 text-sm font-bold">
        Tipo de objeto
        <select
          value={entityType}
          onChange={(event) =>
            setSearchParams(event.target.value ? { entity_type: event.target.value } : {})
          }
          className="min-h-12.5 rounded-full border-2 border-navy bg-white px-4 text-base font-normal"
        >
          <option value="">Todos</option>
          {Object.entries(ENTITY_TYPE_LABELS).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>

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
          Cargando el registro…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState title="No hay acciones registradas de este tipo" />
      ) : (
        <>
          <ol aria-label="Acciones registradas" className="flex flex-col gap-3">
            {data.items.map((entry) => (
              <AuditEntry key={entry.id} entry={entry} />
            ))}
          </ol>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
