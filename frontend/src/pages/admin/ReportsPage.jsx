// Reportes de reseñas (/admin/reports; FR-048 a FR-050, US7 escenarios 3 a 6): la cola de
// pendientes, de la más antigua a la más reciente, y las decisiones con confirmación y una nota
// opcional. Ocultar, volver a mostrar o eliminar resuelven todos los reportes de la reseña
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { ReportCard } from '../../components/ReportCard.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useReportReasonLabels } from '../../hooks/useReportReasonLabels.js';
import { useToast } from '../../hooks/useToast.js';
import { dismissReport, listReports, moderateReview } from '../../services/moderationService.js';

const FILTERS = [
  { value: 'pending', label: 'Pendientes' },
  { value: 'resolved', label: 'Resueltos' },
];
const MAX_NOTE = 500;

// Título, botón, tono, explicación y aviso de cada decisión
const DECISIONS = {
  hide: {
    title: '¿Ocultar esta reseña?',
    confirm: 'Ocultar reseña',
    tone: 'primary',
    text: 'Dejará de mostrarse y de contar para el promedio y los rankings. Su autor la verá «en revisión» y podrás volver a mostrarla.',
    done: 'Reseña ocultada',
  },
  unhide: {
    title: '¿Volver a mostrar esta reseña?',
    confirm: 'Volver a mostrar',
    tone: 'primary',
    text: 'Volverá a mostrarse y a contar para el promedio y los rankings.',
    done: 'Reseña visible de nuevo',
  },
  delete: {
    title: '¿Eliminar esta reseña?',
    confirm: 'Eliminar reseña',
    tone: 'danger',
    text: 'Dejará de mostrarse y de contar, también para su autor. Si te equivocas, podrás restaurarla en «Reseñas eliminadas».',
    done: 'Reseña eliminada',
  },
  // La que ya borró su autor (V3): nadie puede restaurarla por él
  deleteForever: {
    title: '¿Eliminar esta reseña definitivamente?',
    confirm: 'Eliminar definitivamente',
    tone: 'danger',
    text: 'Su autor ya la borró. La reseña y todos sus reportes desaparecerán y no se podrán recuperar.',
    done: 'Reseña eliminada',
  },
  dismiss: {
    title: '¿Descartar este reporte?',
    confirm: 'Descartar reporte',
    tone: 'primary',
    text: 'La reseña seguirá visible y este reporte quedará cerrado.',
    done: 'Reporte descartado',
  },
};

const ruleOf = ({ action, report }) =>
  DECISIONS[action === 'delete' && report.review.status === 'deleted' ? 'deleteForever' : action];

export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'pending';
  const fetchPage = useCallback(({ page }) => listReports({ status, page }), [status]);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const reasonLabels = useReportReasonLabels();
  const toast = useToast();
  const [decision, setDecision] = useState(null);

  const open = (report, action) =>
    setDecision({ report, action, note: '', busy: false, error: null });

  async function confirmDecision() {
    const { report, action, note } = decision;
    setDecision({ ...decision, busy: true, error: null });
    try {
      if (action === 'dismiss') await dismissReport(report.id, note.trim());
      else await moderateReview(report.review.id, action, note.trim());
      setDecision(null);
      toast.show(ruleOf(decision).done);
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (decisionError) {
      setDecision((current) => ({ ...current, busy: false, error: decisionError }));
    }
  }

  const rule = decision && ruleOf(decision);
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-[40px] leading-tight font-medium">Reportes de reseñas</h1>
        <Link to="/admin/reviews/removed" className="btn btn-secondary">
          Reseñas eliminadas
        </Link>
      </div>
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
          Cargando reportes…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={status === 'pending' ? 'No hay reportes pendientes' : 'No hay reportes resueltos'}
        />
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((report) => (
              <ReportCard
                key={report.id}
                report={report}
                reasonLabel={reasonLabels[report.reason] ?? report.reason}
                onAction={open}
              />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(decision)}
        title={rule?.title ?? ''}
        confirmLabel={rule?.confirm ?? ''}
        busyLabel="Guardando…"
        tone={rule?.tone ?? 'primary'}
        onConfirm={confirmDecision}
        onCancel={() => setDecision(null)}
        busy={decision?.busy}
        error={decision?.error}
      >
        {decision && (
          <div className="flex flex-col gap-3">
            <p>{rule.text}</p>
            <FormField
              label="Nota (opcional)"
              hint="Queda en el registro de acciones."
              multiline
              rows={2}
              maxLength={MAX_NOTE}
              value={decision.note}
              onChange={(event) => setDecision({ ...decision, note: event.target.value })}
            />
          </div>
        )}
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
