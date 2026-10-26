// Ficha de un libro (FR-012): portada, datos, calificación, ofertas de las librerías activas,
// favorito y reseñas (M5). El botón de reserva llega en M4, dentro de OfferList
import { ArrowLeftIcon, StarIcon } from '@phosphor-icons/react';
import { Link, useLocation, useParams } from 'react-router';
import { authorNames } from '../components/BookCard.jsx';
import { BookCover } from '../components/BookCover.jsx';
import { BookReviewsSection } from '../components/BookReviewsSection.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { FavoriteButton } from '../components/FavoriteButton.jsx';
import { OfferList } from '../components/OfferList.jsx';
import { useBook } from '../hooks/useBook.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { genreTone } from '../utils/genreColors.js';
import { NotFoundPage } from './NotFoundPage.jsx';

function BookFacts({ book }) {
  const facts = [
    book.publisher && ['Editorial', book.publisher.name],
    book.publication_year && ['Año', book.publication_year],
    book.isbn && ['ISBN', book.isbn],
  ].filter(Boolean);
  if (facts.length === 0) return null;
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1.5 text-[15px]">
      {facts.map(([term, value]) => (
        <div key={term} className="contents">
          <dt className="opacity-80">{term}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Promedio y número de lectores distintos que cuentan para él (FR-042). */
export function RatingSummary({ book }) {
  if (!book.rating_users) {
    return <p className="text-[15px]">Todavía no tiene calificaciones.</p>;
  }
  const users = book.rating_users === 1 ? '1 lector' : `${book.rating_users} lectores`;
  return (
    <p className="flex items-center gap-1.5 text-[15px] font-semibold">
      <StarIcon weight="fill" size={18} className="text-accent" aria-hidden="true" />
      {book.rating_avg.toFixed(1)} de 5 · {users}
    </p>
  );
}

export function BookDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { book, loading, error, notFound, reload, refresh } = useBook(id);
  const currency = useCurrency();
  // Vuelve al catálogo con la búsqueda y los filtros con los que se abrió el libro
  const backTo = `/books${location.state?.catalogSearch ?? ''}`;

  if (notFound) return <NotFoundPage />;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <Link to={backTo} className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver al catálogo
      </Link>

      {error ? (
        <ErrorMessage
          action={
            <button
              type="button"
              onClick={reload}
              className="min-h-11.5 rounded-full border-2 border-navy bg-white px-5.5 font-bold text-navy"
            >
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading ? (
        <p role="status" className="text-muted">
          Cargando el libro…
        </p>
      ) : (
        <>
          <BookDetail book={book} currency={currency} />
          <BookReviewsSection key={book.id} book={book} onChanged={refresh} />
        </>
      )}
    </div>
  );
}

function BookDetail({ book, currency }) {
  const tone = genreTone(book.genre?.slug);
  return (
    <article className="flex flex-wrap items-start gap-8">
      <div
        className={`flex flex-[1_1_340px] flex-wrap gap-5 rounded-3xl p-6 text-ink sm:flex-nowrap ${tone.tint}`}
      >
        <BookCover book={book} className="w-32 flex-none self-start bg-white" />
        <div className="flex min-w-0 flex-col gap-3">
          <span
            className={`self-start rounded-full bg-white px-3 py-1 text-sm font-bold ${tone.text}`}
          >
            {book.genre?.name ?? 'Sin categoría'}
          </span>
          <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[38px]">
            {book.title}
          </h1>
          <p className="text-lg font-semibold">{authorNames(book.authors)}</p>
          <RatingSummary book={book} />
          <span className="self-start">
            <FavoriteButton key={book.id} book={book} />
          </span>
          {book.description && <p>{book.description}</p>}
          <BookFacts book={book} />
        </div>
      </div>

      <section className="flex flex-[1_1_420px] flex-col gap-3">
        <h2 className="font-display text-[26px] font-semibold">Dónde conseguirlo</h2>
        <OfferList offers={book.offers} currency={currency} book={book} />
      </section>
    </article>
  );
}
