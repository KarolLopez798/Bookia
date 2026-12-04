// Tarjeta de un reporte en la cola de moderación (M6): motivo, quién reporta, la reseña con su
// libro y las acciones que admite su estado. Una reseña borrada por su autor no muestra su texto
import { Link } from 'react-router';
import { formatDateTime } from '../utils/formatDate.js';
import { RatingStars } from './RatingStars.jsx';

export const RESOLUTION_LABELS = {
  hidden: 'Reseña ocultada',
  unhidden: 'Reseña vuelta a mostrar',
  deleted: 'Reseña eliminada',
  dismissed: 'Reporte descartado',
};

const REVIEW_STATUS_LABELS = {
  visible: 'Visible',
  hidden: 'Oculta',
  removed: 'Eliminada',
  deleted: 'Borrada por su autor',
};

const ACTION_BUTTON = 'btn btn-sm';

/**
 * Nombre accesible de cada acción, con el contexto que le falta al texto visible (H2): todas las
 * tarjetas tienen los mismos botones, y descartar se refiere a un reporte concreto.
 */
export function actionName(report, action, label) {
  const review = `la reseña de ${report.review.author.name} sobre «${report.review.book.title}»`;
  if (action === 'dismiss') {
    return `Descartar el reporte de ${report.reporter?.name ?? 'una cuenta eliminada'} sobre ${review}`;
  }
  return `${label}: ${review}`;
}

/**
 * Acciones según el estado de la reseña. Un reporte pendiente admite todas las que encajan; uno ya
 * resuelto solo las de una reseña que sigue oculta, porque ocultarla resuelve todos sus reportes y
 * esta tarjeta es el único sitio desde el que volver a mostrarla o eliminarla (FR-048)
 */
export function actionsFor(report) {
  if (!report.review) return [];
  const { status } = report.review;
  const pending = report.status === 'pending';
  if (!pending && status !== 'hidden') return [];
  return [
    pending && status === 'visible' && { action: 'hide', label: 'Ocultar reseña' },
    status === 'hidden' && { action: 'unhide', label: 'Volver a mostrar' },
    {
      action: 'delete',
      // Solo la que ya borró su autor desaparece: las demás se pueden restaurar (V3)
      label: status === 'deleted' ? 'Eliminar definitivamente' : 'Eliminar reseña',
    },
    pending && { action: 'dismiss', label: 'Descartar reporte' },
  ].filter(Boolean);
}

export function ReportCard({ report, reasonLabel, onAction }) {
  const { review } = report;
  return (
    <li className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-5.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-[20px] leading-tight font-medium">{reasonLabel}</h2>
        <span className="text-sm text-muted">{formatDateTime(report.created_at)}</span>
      </div>
      <p className="text-[15px]">
        Reportada por <strong>{report.reporter?.name ?? 'una cuenta eliminada'}</strong>
      </p>
      {report.description && <p className="text-[15px] italic">«{report.description}»</p>}

      {review ? (
        <div className="flex flex-col gap-1.5 rounded-md border border-line bg-paper p-4">
          <p className="flex flex-wrap items-center gap-2 text-sm">
            <span className="rounded-full bg-chip px-2.5 py-0.5 font-bold">
              {REVIEW_STATUS_LABELS[review.status] ?? review.status}
            </span>
            <span>
              Reseña de <strong>{review.author.name}</strong> sobre{' '}
              <Link to={`/books/${review.book.id}`}>{review.book.title}</Link>
            </span>
          </p>
          <RatingStars value={review.rating} />
          {review.comment === null ? (
            <p className="text-[15px] text-muted">
              El autor borró esta reseña; su texto ya no se muestra.
            </p>
          ) : (
            <p className="text-[15px] whitespace-pre-line">{review.comment}</p>
          )}
        </div>
      ) : (
        <p className="text-[15px] text-muted">La reseña ya no existe.</p>
      )}

      {report.status === 'resolved' && (
        <p className="text-[15px]">
          <strong>{RESOLUTION_LABELS[report.resolution] ?? 'Resuelto'}</strong>
          {report.resolved_at && ` el ${formatDateTime(report.resolved_at)}`}
          {report.resolution_note && ` · ${report.resolution_note}`}
        </p>
      )}

      {actionsFor(report).length > 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {actionsFor(report).map(({ action, label }) => (
            <button
              key={action}
              type="button"
              onClick={() => onAction(report, action)}
              aria-label={actionName(report, action, label)}
              className={
                action === 'delete'
                  ? `${ACTION_BUTTON} btn-danger`
                  : action === 'dismiss'
                    ? `${ACTION_BUTTON} btn-secondary`
                    : `${ACTION_BUTTON} btn-primary`
              }
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}
