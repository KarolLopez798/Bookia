// Revisión de precios altos (/admin/prices; T111): los precios de más de $3,000.00 que proponen
// las librerías, en sus ofertas o como precio de referencia de un libro. El administrador los
// aprueba o los rechaza con un motivo que la librería recibe en su aviso
import { useCallback, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { FormField } from '../../components/FormField.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useCurrency } from '../../hooks/useCurrency.js';
import { useToast } from '../../hooks/useToast.js';
import {
  approvePriceReview,
  listPriceReviews,
  rejectPriceReview,
} from '../../services/priceReviewsService.js';
import { formatDateTime } from '../../utils/formatDate.js';
import { formatPrice } from '../../utils/formatPrice.js';

const FILTERS = [
  { value: 'pending', label: 'Pendientes' },
  { value: 'approved', label: 'Aprobadas' },
  { value: 'rejected', label: 'Rechazadas' },
];
// Tope del modelo PriceReview: el motivo cabe entero en el aviso de la librería
const MAX_REASON = 200;

function describe(review) {
  if (review.kind === 'reference') return 'Precio de referencia de un libro propuesto';
  return review.previous_price_cents == null ? 'Oferta nueva' : 'Subida de precio de una oferta';
}

function PriceReviewCard({ review, currency, onApprove, onReject }) {
  // Nombre accesible con contexto: cada tarjeta tiene los mismos botones (H2)
  const target = `${review.book?.title ?? 'libro retirado'} en ${review.store?.name ?? 'librería retirada'}`;
  return (
    <li className="flex flex-col gap-2 rounded-[20px] border border-line bg-white p-5.5">
      <p className="text-sm font-bold text-muted">{describe(review)}</p>
      <h2 className="font-display text-[22px] leading-tight font-semibold">
        {review.book ? (
          <Link to={`/books/${review.book.id}`}>{review.book.title}</Link>
        ) : (
          'Libro retirado'
        )}
      </h2>
      <p className="text-[15px]">
        <strong>{review.store?.name ?? 'Librería retirada'}</strong>
      </p>
      <p className="text-[15px]">
        Precio pedido:{' '}
        <strong className="tabular-nums">
          {formatPrice(review.requested_price_cents, currency)}
        </strong>
        {review.previous_price_cents != null && (
          <span className="text-muted">
            {' '}
            · ahora {formatPrice(review.previous_price_cents, currency)}
          </span>
        )}
      </p>
      <p className="text-sm text-muted">Pedido el {formatDateTime(review.created_at)}</p>
      {review.status === 'rejected' && (
        <p className="text-[15px]">
          <strong>Motivo del rechazo:</strong> {review.rejection_reason}
        </p>
      )}
      {review.status === 'pending' && (
        <div className="mt-1 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onApprove(review)}
            aria-label={`Aprobar el precio de ${target}`}
            className="min-h-10.5 rounded-full bg-accent px-4.5 font-bold text-white hover:bg-accent-dark"
          >
            Aprobar
          </button>
          <button
            type="button"
            onClick={() => onReject(review)}
            aria-label={`Rechazar el precio de ${target}`}
            className="min-h-10.5 rounded-full px-3.5 font-bold text-danger hover:bg-danger-bg"
          >
            Rechazar
          </button>
        </div>
      )}
    </li>
  );
}

export function PriceReviewsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'pending';
  const fetchPage = useCallback(({ page }) => listPriceReviews({ status, page }), [status]);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);
  const currency = useCurrency();
  const toast = useToast();
  const [decision, setDecision] = useState(null);

  const open = (action) => (review) =>
    setDecision({ action, review, reason: '', busy: false, error: null, reasonError: null });

  async function confirmDecision() {
    const { action, review, reason } = decision;
    if (action === 'reject' && !reason.trim()) {
      setDecision({ ...decision, reasonError: 'Explica el motivo del rechazo' });
      return;
    }
    setDecision({ ...decision, busy: true, error: null, reasonError: null });
    try {
      if (action === 'approve') await approvePriceReview(review.id);
      else await rejectPriceReview(review.id, reason.trim());
      setDecision(null);
      toast.show(action === 'approve' ? 'Precio aprobado' : 'Precio rechazado');
      reload();
    } catch (decisionError) {
      setDecision((current) => ({ ...current, busy: false, error: decisionError }));
    }
  }

  const price = decision ? formatPrice(decision.review.requested_price_cents, currency) : '';
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Revisión de precios</h1>
      <p className="text-muted">
        Precios de más de $3,000.00 que proponen las librerías. Hasta que decidas, una oferta nueva
        no se publica y una subida mantiene el precio anterior.
      </p>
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
          Cargando revisiones…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState title="No hay precios en este estado" />
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((review) => (
              <PriceReviewCard
                key={review.id}
                review={review}
                currency={currency}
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
            ? `¿${decision.action === 'approve' ? 'Aprobar' : 'Rechazar'} ${price} para «${decision.review.book?.title ?? 'este libro'}»?`
            : ''
        }
        confirmLabel={decision?.action === 'approve' ? 'Aprobar precio' : 'Rechazar precio'}
        busyLabel="Guardando…"
        tone={decision?.action === 'approve' ? 'primary' : 'danger'}
        onConfirm={confirmDecision}
        onCancel={() => setDecision(null)}
        busy={decision?.busy}
        error={decision?.error}
      >
        {decision?.action === 'approve' ? (
          <p>El precio se publicará y la librería recibirá el aviso.</p>
        ) : (
          decision && (
            <FormField
              label="Motivo y detalles del rechazo *"
              hint={`La librería lo recibirá en su aviso. Hasta ${MAX_REASON} caracteres.`}
              multiline
              rows={3}
              maxLength={MAX_REASON}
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
