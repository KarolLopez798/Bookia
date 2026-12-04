// Lista de reseñas (FR-041 a FR-043): autor o libro, fecha, estrellas y comentario. Las que ya no
// cuentan para el promedio llevan la marca «Historial», las ocultas por moderación, «En revisión», y
// las que su autor borró y aún puede recuperar, «Borrada» (V3)
import { ClockCounterClockwiseIcon, EyeSlashIcon, TrashIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { formatDateTime } from '../utils/formatDate.js';
import { RatingStars } from './RatingStars.jsx';

const BADGE = 'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-sm font-bold';

function ReviewBadges({ review }) {
  if (review.status === 'hidden') {
    return (
      <span className={`${BADGE} bg-out-bg text-out-fg`}>
        <EyeSlashIcon weight="duotone" size={16} aria-hidden="true" />
        En revisión
      </span>
    );
  }
  if (review.status === 'deleted') {
    return (
      <span className={`${BADGE} bg-danger-bg text-danger-fg`}>
        <TrashIcon weight="duotone" size={16} aria-hidden="true" />
        Borrada
      </span>
    );
  }
  if (!review.is_current) {
    return (
      <span
        className={`${BADGE} bg-chip text-navy`}
        title="Es una reseña anterior del mismo lector: no cuenta para el promedio"
      >
        <ClockCounterClockwiseIcon weight="duotone" size={16} aria-hidden="true" />
        Historial
      </span>
    );
  }
  return null;
}

/**
 * `showBook`: en «Mis reseñas» el encabezado es el libro en lugar del autor.
 * `renderActions(review)`: botones de cada reseña (reportar, editar o borrar).
 */
export function ReviewList({ reviews, showBook = false, renderActions }) {
  return (
    <ul className="flex flex-col gap-3">
      {reviews.map((review) => (
        <li
          key={review.id}
          className="flex flex-col gap-2 rounded-md border border-line bg-white px-5 py-4.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            {showBook ? (
              <Link to={`/books/${review.book.id}`} className="font-display text-xl font-medium">
                {review.book.title}
              </Link>
            ) : (
              <span className="font-bold">{review.author.name}</span>
            )}
            <ReviewBadges review={review} />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            <RatingStars value={review.rating} />
            <span>{formatDateTime(review.created_at)}</span>
            {review.edited_at && <span>(editada)</span>}
          </div>
          <p className="break-words whitespace-pre-line">{review.comment}</p>
          {renderActions?.(review)}
        </li>
      ))}
    </ul>
  );
}
