// Reseñas en la ficha del libro (FR-041 a FR-043 y FR-047): el lector publica (puede publicar
// varias del mismo libro) y reporta las ajenas; un visitante ve la invitación a iniciar sesión.
// Tras publicar, `onChanged()` avisa a la ficha para que actualice el promedio mostrado
import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { useAuth } from '../hooks/useAuth.js';
import { useBookReviews } from '../hooks/useReviews.js';
import { useToast } from '../hooks/useToast.js';
import { createReview } from '../services/reviewsService.js';
import { EmailVerificationNotice, needsVerification } from './EmailVerificationNotice.jsx';
import { EmptyState } from './EmptyState.jsx';
import { ErrorMessage } from './ErrorMessage.jsx';
import { Pagination } from './Pagination.jsx';
import { ReportDialog } from './ReportDialog.jsx';
import { ReviewForm } from './ReviewForm.jsx';
import { ReviewList } from './ReviewList.jsx';
import { Toast } from './Toast.jsx';

const LINK_BUTTON = 'min-h-11 font-bold text-ink underline hover:text-navy-hover';

function WriteReview({ book, onPublished }) {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading' || (user && user.role !== 'user')) return null;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return (
      <p className="rounded-md border border-line bg-white px-5 py-4">
        Para escribir una reseña, <Link to={`/login?next=${next}`}>inicia sesión</Link> o{' '}
        <Link to={`/register?next=${next}`}>crea una cuenta de lector</Link>.
      </p>
    );
  }
  if (needsVerification(user)) return <EmailVerificationNotice action="escribir una reseña" />;
  return (
    <ReviewForm
      title="Escribe una reseña"
      submitLabel="Publicar reseña"
      busyLabel="Publicando…"
      resetOnSuccess
      onSubmit={async (values) => {
        await createReview(book.id, values);
        onPublished();
      }}
    />
  );
}

export function BookReviewsSection({ book, onChanged }) {
  const { user } = useAuth();
  const { page, setPage, data, loading, error, reload } = useBookReviews(book.id);
  const [reporting, setReporting] = useState(null);
  const toast = useToast();

  function handlePublished() {
    // La reseña nueva es la más reciente: aparece al principio de la primera página
    if (page === 1) reload();
    else setPage(1);
    onChanged?.();
    toast.show('Reseña publicada');
  }

  const renderActions = (review) => {
    if (user?.role !== 'user') return null;
    if (review.author.id === user.id) {
      return (
        <Link to="/me/reviews" className="self-start text-sm font-bold">
          Editar o borrar en Mis reseñas
        </Link>
      );
    }
    // Reportar exige el correo confirmado: lo explica el aviso de «escribir una reseña»
    if (needsVerification(user)) return null;
    return (
      <button
        type="button"
        onClick={() => setReporting(review)}
        className={`self-start text-sm ${LINK_BUTTON}`}
      >
        Reportar reseña de {review.author.name}
      </button>
    );
  };

  const total = data?.total ?? book.reviews_count ?? 0;
  return (
    <section aria-labelledby="reviews-title" className="flex flex-col gap-4">
      <h2 id="reviews-title" className="font-display text-[26px] font-medium">
        Reseñas {data && <span className="text-muted">({total})</span>}
      </h2>
      <WriteReview book={book} onPublished={handlePublished} />

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className={LINK_BUTTON}>
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : !data || (loading && data.items.length === 0) ? (
        <p role="status" className="text-muted">
          Cargando las reseñas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Todavía no hay reseñas"
          description="Sé la primera persona en contar qué te pareció este libro."
        />
      ) : (
        <>
          <ReviewList reviews={data.items} renderActions={renderActions} />
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}

      {reporting && (
        <ReportDialog
          review={reporting}
          onClose={() => setReporting(null)}
          onReported={() => {
            setReporting(null);
            toast.show('Gracias. La administración revisará tu reporte.');
          }}
        />
      )}
      <Toast message={toast.message} onDismiss={toast.dismiss} />
    </section>
  );
}
