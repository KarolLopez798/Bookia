// «Mis reseñas» del lector (FR-043 y FR-044; US6 escenarios 3 a 5): sus reseñas visibles y en
// revisión, con edición en línea y borrado con confirmación. Las borradas siguen aquí 30 días, con
// la opción de recuperarlas (V3, FR-028)
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { Link } from 'react-router';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ReviewForm } from '../components/ReviewForm.jsx';
import { ReviewList } from '../components/ReviewList.jsx';
import { Toast } from '../components/Toast.jsx';
import { useMyReviews } from '../hooks/useReviews.js';
import { useToast } from '../hooks/useToast.js';
import { deleteReview, recoverReview, updateReview } from '../services/reviewsService.js';
import { formatDateTime } from '../utils/formatDate.js';
import { OUTLINE_BUTTON } from './CatalogPage.jsx';

const SMALL_BUTTON = 'btn btn-sm';

/** Acción de una reseña borrada: recuperarla antes de la fecha límite. */
function RecoverAction({ review, onRecovered }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function recover() {
    setBusy(true);
    setError(null);
    try {
      await recoverReview(review.id);
      onRecovered();
    } catch (recoverError) {
      setError(recoverError);
      setBusy(false);
    }
  }

  return (
    <>
      <p className="text-sm text-muted">
        Solo la ves tú. Puedes recuperarla hasta el {formatDateTime(review.recoverable_until)};
        después su texto se eliminará para siempre.
      </p>
      {error && <ErrorMessage>{error.message}</ErrorMessage>}
      <button
        type="button"
        onClick={recover}
        disabled={busy}
        aria-label={`Recuperar tu reseña de «${review.book.title}»`}
        className={`${SMALL_BUTTON} btn-secondary self-start`}
      >
        {busy ? 'Recuperando…' : 'Recuperar'}
      </button>
    </>
  );
}

export function MyReviewsPage() {
  const { page, setPage, data, error, reload } = useMyReviews();
  const [editingId, setEditingId] = useState(null);
  const [deletion, setDeletion] = useState(null);
  const toast = useToast();

  async function save(review, values) {
    await updateReview(review.id, values);
    setEditingId(null);
    reload();
    toast.show('Reseña actualizada');
  }

  async function confirmDelete() {
    setDeletion((current) => ({ ...current, busy: true, error: null }));
    try {
      await deleteReview(deletion.review.id);
      setDeletion(null);
      reload();
      toast.show('Reseña borrada');
    } catch (deleteError) {
      setDeletion((current) => current && { ...current, busy: false, error: deleteError });
    }
  }

  const renderActions = (review) =>
    review.status === 'deleted' ? (
      <RecoverAction
        review={review}
        onRecovered={() => {
          reload();
          toast.show('Reseña recuperada');
        }}
      />
    ) : (
      renderOwnActions(review)
    );

  const renderOwnActions = (review) => (
    <>
      {review.status === 'hidden' && (
        <p className="text-sm text-muted">
          La administración está revisando esta reseña: mientras tanto no se muestra en la ficha del
          libro ni cuenta para su promedio.
        </p>
      )}
      {editingId === review.id ? (
        <ReviewForm
          title={`Editar tu reseña de «${review.book.title}»`}
          initial={review}
          submitLabel="Guardar cambios"
          onSubmit={(values) => save(review, values)}
          onCancel={() => setEditingId(null)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setEditingId(review.id)}
            className={`${SMALL_BUTTON} btn-secondary`}
          >
            Editar
          </button>
          <button
            type="button"
            onClick={() => setDeletion({ review, busy: false, error: null })}
            className={`${SMALL_BUTTON} btn-danger border-danger`}
          >
            Borrar
          </button>
        </div>
      )}
    </>
  );

  return (
    <div className="mx-auto flex max-w-205 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/me" className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a mi perfil
      </Link>
      <h1 className="font-display text-[34px] leading-tight font-medium sm:text-[40px]">
        Mis reseñas
      </h1>

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className={OUTLINE_BUTTON}>
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : !data ? (
        <p role="status" className="text-muted">
          Cargando tus reseñas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Todavía no has publicado reseñas"
          description="Abre la ficha de un libro que hayas leído y cuenta qué te pareció."
          action={
            <Link to="/books" className={OUTLINE_BUTTON}>
              Explorar el catálogo
            </Link>
          }
        />
      ) : (
        <>
          <p className="text-[15px] text-muted">
            Si publicas varias reseñas de un mismo libro, para su promedio cuenta la más reciente;
            las anteriores quedan como historial.
          </p>
          <ReviewList reviews={data.items} showBook renderActions={renderActions} />
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      <ConfirmDialog
        open={Boolean(deletion)}
        title="¿Borrar esta reseña?"
        confirmLabel="Borrar reseña"
        busyLabel="Borrando…"
        onConfirm={confirmDelete}
        onCancel={() => setDeletion(null)}
        busy={deletion?.busy}
        error={deletion?.error}
      >
        <p>
          Dejará de mostrarse y de contar para el promedio; si tienes una reseña anterior de este
          libro, volverá a contar. Podrás recuperarla desde esta página durante 30 días.
        </p>
      </ConfirmDialog>
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </div>
  );
}
