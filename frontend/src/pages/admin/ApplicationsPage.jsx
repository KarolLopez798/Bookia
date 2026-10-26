// Solicitudes de cuenta de librería (/admin/applications; FR-020, US3 escenarios 2 y 3, US8
// escenario 1): filtrar por estado, aprobar o rechazar con un motivo obligatorio
import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useToast } from '../../hooks/useToast.js';
import {
  approveApplication,
  listApplications,
  rejectApplication,
} from '../../services/storeApplicationsService.js';
import { formatDateTime } from '../../utils/formatDate.js';

const FILTERS = [
  { value: 'pending', label: 'Pendientes' },
  { value: 'approved', label: 'Aprobadas' },
  { value: 'rejected', label: 'Rechazadas' },
];

function ApplicationCard({ application, onApprove, onReject }) {
  return (
    <li className="flex flex-col gap-2 rounded-[20px] border border-line bg-white p-5.5">
      <h2 className="font-display text-[22px] leading-tight font-semibold">
        {application.store_name}
      </h2>
      <p className="text-[15px]">
        <strong>{application.user?.name ?? 'Cuenta eliminada'}</strong>
        {application.user && <span className="text-muted"> · {application.user.email}</span>}
      </p>
      <p className="text-[15px] text-muted">
        {application.address} · {application.opening_hours} · {application.phone}
      </p>
      {application.message && <p className="text-[15px] italic">«{application.message}»</p>}
      <p className="text-sm text-muted">Enviada el {formatDateTime(application.created_at)}</p>
      {application.status === 'rejected' && (
        <p className="text-[15px]">
          <strong>Motivo del rechazo:</strong> {application.rejection_reason}
        </p>
      )}
      {application.status === 'pending' && (
        <div className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onApprove(application)}
            aria-label={`Aprobar la solicitud de ${application.store_name}`}
            className="min-h-10.5 rounded-full bg-accent px-4.5 font-bold text-white hover:bg-accent-dark"
          >
            Aprobar
          </button>
          <button
            type="button"
            onClick={() => onReject(application)}
            aria-label={`Rechazar la solicitud de ${application.store_name}`}
            className="min-h-10.5 rounded-full px-3.5 font-bold text-danger hover:bg-danger-bg"
          >
            Rechazar
          </button>
        </div>
      )}
    </li>
  );
}

export function ApplicationsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'pending';
  const fetchPage = useCallback(({ page }) => listApplications({ status, page }), [status]);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const toast = useToast();
  const [decision, setDecision] = useState(null);

  const open = (action) => (application) =>
    setDecision({ action, application, reason: '', busy: false, error: null, reasonError: null });

  async function confirmDecision() {
    const { action, application, reason } = decision;
    if (action === 'reject' && !reason.trim()) {
      setDecision({ ...decision, reasonError: 'Indica el motivo del rechazo' });
      return;
    }
    setDecision({ ...decision, busy: true, error: null, reasonError: null });
    try {
      if (action === 'approve') await approveApplication(application.id);
      else await rejectApplication(application.id, reason.trim());
      setDecision(null);
      toast.show(action === 'approve' ? 'Solicitud aprobada' : 'Solicitud rechazada');
      reload();
    } catch (decisionError) {
      setDecision((current) => ({ ...current, busy: false, error: decisionError }));
    }
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">
        Solicitudes de librería
      </h1>
      <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
        {FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            aria-pressed={status === filter.value}
            onClick={() => setSearchParams({ status: filter.value })}
            className={`min-h-10.5 rounded-full border-2 px-4.5 font-bold ${
              status === filter.value
                ? 'border-navy bg-navy text-white'
                : 'border-navy bg-white text-navy'
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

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
          Cargando solicitudes…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState title="No hay solicitudes en este estado" />
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((application) => (
              <ApplicationCard
                key={application.id}
                application={application}
                onApprove={open('approve')}
                onReject={open('reject')}
              />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(decision)}
        title={
          decision
            ? `¿${decision.action === 'approve' ? 'Aprobar' : 'Rechazar'} «${decision.application.store_name}»?`
            : ''
        }
        confirmLabel={decision?.action === 'approve' ? 'Aprobar solicitud' : 'Rechazar solicitud'}
        busyLabel="Guardando…"
        tone={decision?.action === 'approve' ? 'primary' : 'danger'}
        onConfirm={confirmDecision}
        onCancel={() => setDecision(null)}
        busy={decision?.busy}
        error={decision?.error}
      >
        {decision?.action === 'approve' ? (
          <p>
            La cuenta pasará a ser de librería y se creará su establecimiento con los datos de la
            solicitud.
          </p>
        ) : (
          decision && (
            <FormField
              label="Motivo del rechazo *"
              hint="El solicitante lo verá y podrá enviar otra solicitud."
              multiline
              rows={3}
              maxLength={500}
              value={decision.reason}
              onChange={(event) => setDecision({ ...decision, reason: event.target.value })}
              error={decision.reasonError}
            />
          )
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
