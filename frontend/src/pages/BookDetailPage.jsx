// Detalle de un libro (historia 1, escenarios 4 y 5; FR-012): datos y dónde conseguirlo
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link, useLocation, useParams } from 'react-router';
import { authorNames } from '../components/BookCard.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { StoreAvailabilityList } from '../components/StoreAvailabilityList.jsx';
import { useBook } from '../hooks/useBook.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { formatPrice } from '../utils/formatPrice.js';
import { genreTone } from '../utils/genreColors.js';
import { NotFoundPage } from './NotFoundPage.jsx';

function BookFacts({ book, currency }) {
  const facts = [
    book.publisher && ['Editorial', book.publisher.name],
    book.publication_year && ['Año', book.publication_year],
    ['ISBN', book.isbn],
    ['Precio de referencia', formatPrice(book.price_cents, currency)],
  ].filter(Boolean);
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

export function BookDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const { book, loading, error, notFound, reload } = useBook(id);
  const currency = useCurrency();
  // Vuelve al catálogo con la búsqueda y los filtros con los que se abrió el libro
  const backTo = `/${location.state?.catalogSearch ?? ''}`;

  if (notFound) return <NotFoundPage />;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <Link to={backTo} className="flex items-center gap-1.5 self-start text-sm font-bold">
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
        <BookDetail book={book} currency={currency} />
      )}
    </div>
  );
}

function BookDetail({ book, currency }) {
  const tone = genreTone(book.genre?.slug);
  return (
    <article className="flex flex-wrap items-start gap-8">
      <div className={`flex flex-[1_1_340px] flex-col gap-3 rounded-3xl p-6 text-ink ${tone.tint}`}>
        <span
          className={`self-start rounded-full bg-white px-3 py-1 text-sm font-bold ${tone.text}`}
        >
          {book.genre?.name ?? 'Sin género'}
        </span>
        <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[38px]">
          {book.title}
        </h1>
        <p className="text-lg font-semibold">{authorNames(book.authors)}</p>
        {book.description && <p>{book.description}</p>}
        <BookFacts book={book} currency={currency} />
      </div>

      <section className="flex flex-[1_1_420px] flex-col gap-3">
        <h2 className="font-display text-[26px] font-semibold">Dónde conseguirlo</h2>
        <StoreAvailabilityList stores={book.stores} currency={currency} />
      </section>
    </article>
  );
}
