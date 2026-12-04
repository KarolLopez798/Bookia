// Reseñas eliminadas por la moderación (/admin/reviews/removed; V3, FR-026 y FR-027), de la más
// reciente a la más antigua, con la opción de restaurarlas
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { RatingStars } from '../../components/RatingStars.jsx';
import { Toast } from '../../components/Toast.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { useToast } from '../../hooks/useToast.js';
import { listRemovedReviews, restoreReview } from '../../services/moderationService.js';
import { formatDateTime } from '../../utils/formatDate.js';

function RemovedReview({ review, onRestore }) {
  return (
    <li className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-5.5">
      <h2 className="font-display text-[20px] leading-tight font-medium">
        <Link to={`/books/${review.book.id}`}>{review.book.title}</Link>
      </h2>
      <p className="text-sm text-muted">
        {review.author.name} · Publicada el {formatDateTime(review.created_at)} · Eliminada el{' '}
        {formatDateTime(review.removed_at)}
      </p>
      <RatingStars value={review.rating} />
      <p className="text-[15px] break-words whitespace-pre-line">{review.comment}</p>
      <div className="mt-auto flex pt-1">
        <button
          type="button"
          onClick={() => onRestore(review)}
          aria-label={`Restaurar la reseña de ${review.author.name} sobre «${review.book.title}»`}
          className="btn btn-sm btn-primary"
        >
          Restaurar
        </button>
      </div>
    </li>
  );
}

export function RemovedReviewsPage() {
  const { page, data, loading, error, setPage, reload } = useAdminList(listRemovedReviews);
  const toast = useToast();
  // {review, busy, error} con el diálogo abierto
  const [restoring, setRestoring] = useState(null);

  async function confirm() {
    setRestoring({ ...restoring, busy: true, error: null });
    try {
      await restoreReview(restoring.review.id);
      setRestoring(null);
      toast.show('Reseña restaurada');
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      else reload();
    } catch (restoreError) {
      setRestoring((current) => current && { ...current, busy: false, error: restoreError });
    }
  }

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <Link
        to="/admin/reports"
        className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold"
      >
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a los reportes
      </Link>
      <h1 className="font-display text-[40px] leading-tight font-medium">Reseñas eliminadas</h1>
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
          Cargando reseñas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No hay reseñas eliminadas"
          description="Aquí aparecen las que elimines al moderar. Las que borra su autor solo puede recuperarlas esa persona."
        />
      ) : (
        <>
          <ul className="grid gap-4 lg:grid-cols-2">
            {data.items.map((review) => (
              <RemovedReview
                key={review.id}
                review={review}
                onRestore={(item) => setRestoring({ review: item, busy: false, error: null })}
              />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
      <ConfirmDialog
        open={Boolean(restoring)}
        title="¿Restaurar esta reseña?"
        confirmLabel="Restaurar reseña"
        busyLabel="Restaurando…"
        tone="primary"
        onConfirm={confirm}
        onCancel={() => setRestoring(null)}
        busy={restoring?.busy}
        error={restoring?.error}
      >
        <p>
          Volverá a mostrarse en la ficha del libro con su fecha original y a contar para el
          promedio y los rankings.
        </p>
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
