// Fila de la sección Reseñas del panel (M6): cifras del libro y sus comentarios desplegables,
// que se cargan al abrir la fila con GET /books/:id/reviews
import { CaretDownIcon } from '@phosphor-icons/react';
import { useCallback, useEffect, useId, useState } from 'react';
import { Link } from 'react-router';
import { listBookReviews } from '../services/reviewsService.js';
import { formatDateTime } from '../utils/formatDate.js';
import { authorNames } from './BookCard.jsx';
import { RatingStars } from './RatingStars.jsx';

function Comments({ bookId }) {
  const [state, setState] = useState({ items: [], page: 0, totalPages: 1, error: null });
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    async (page) => {
      setLoading(true);
      try {
        const result = await listBookReviews(bookId, { page });
        setState((current) => ({
          items: page === 1 ? result.items : [...current.items, ...result.items],
          page,
          totalPages: result.total_pages,
          error: null,
        }));
      } catch (error) {
        setState((current) => ({ ...current, error }));
      } finally {
        setLoading(false);
      }
    },
    [bookId],
  );

  // Primera página al abrir la fila
  useEffect(() => {
    load(1);
  }, [load]);

  return (
    <div className="flex flex-col gap-2.5">
      {state.error && (
        <p role="alert" className="text-sm font-semibold text-danger-fg">
          {state.error.message}
        </p>
      )}
      <ul className="flex flex-col gap-2">
        {state.items.map((review) => (
          <li key={review.id} className="rounded-2xl border border-line bg-white p-3.5">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              <strong>{review.author.name}</strong>
              <RatingStars value={review.rating} size={16} />
              <span className="text-muted">{formatDateTime(review.created_at)}</span>
              {!review.is_current && <span className="text-muted">· Historial</span>}
            </p>
            <p className="mt-1 text-[15px] whitespace-pre-line">{review.comment}</p>
          </li>
        ))}
      </ul>
      {loading && (
        <p role="status" className="text-sm text-muted">
          Cargando comentarios…
        </p>
      )}
      {!loading && state.page > 0 && state.page < state.totalPages && (
        <button
          type="button"
          onClick={() => load(state.page + 1)}
          className="self-start rounded-full border-2 border-navy px-3.5 py-1 text-sm font-bold text-navy hover:bg-navy/5"
        >
          Cargar más comentarios
        </button>
      )}
    </div>
  );
}

export function ReviewStatsRow({ row }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { book } = row;
  const users = row.rating_users === 1 ? '1 lector' : `${row.rating_users} lectores`;
  return (
    <li className="flex flex-col gap-3 rounded-[20px] border border-line bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link to={`/books/${book.id}`} className="font-display text-[20px] font-semibold">
            {book.title}
          </Link>
          <span className="text-sm text-muted">{authorNames(book.authors)}</span>
        </div>
        <dl className="flex flex-wrap gap-x-5 gap-y-1 text-[15px]">
          <div>
            <dt className="text-sm text-muted">Promedio</dt>
            <dd className="font-bold">
              {row.rating_avg === null ? '—' : `${row.rating_avg.toFixed(1)} de 5`}
            </dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Cuentan</dt>
            <dd className="font-bold">{users}</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Reseñas</dt>
            <dd className="font-bold">{row.reviews_count}</dd>
          </div>
        </dl>
      </div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((current) => !current)}
        className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold text-navy"
      >
        <CaretDownIcon
          weight="duotone"
          size={16}
          aria-hidden="true"
          className={open ? 'rotate-180' : ''}
        />
        {open ? 'Ocultar comentarios' : `Ver comentarios de «${book.title}»`}
      </button>
      {open && (
        <div id={panelId} className="rounded-2xl bg-paper p-3.5">
          <Comments bookId={book.id} />
        </div>
      )}
    </li>
  );
}
