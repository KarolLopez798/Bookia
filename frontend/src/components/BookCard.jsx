// Tarjeta del catálogo: portada, categoría, título, autores y precio «desde» o aviso de
// indisponibilidad (FR-011). Nunca muestra el precio de referencia (FR-018)
import { Link } from 'react-router';
import { formatPrice } from '../utils/formatPrice.js';
import { genreTone } from '../utils/genreColors.js';
import { BookCover } from './BookCover.jsx';

export const authorNames = (authors) => authors.map((author) => author.name).join(', ');

function PriceLine({ book, currency }) {
  if (book.is_available) {
    return (
      <span className="mt-auto text-lg font-bold">
        Desde {formatPrice(book.min_price_cents, currency)}
      </span>
    );
  }
  return (
    <span className="mt-auto self-start rounded-full border border-out-line bg-out-bg px-3 py-1 text-sm font-bold text-out-fg">
      Sin existencias
    </span>
  );
}

export function BookCard({ book, currency, catalogSearch = '' }) {
  const tone = genreTone(book.genre?.slug);
  return (
    <Link
      to={`/books/${book.id}`}
      state={{ catalogSearch }}
      className="flex flex-col overflow-hidden rounded-[20px] border border-line bg-white text-ink no-underline shadow-[0_2px_0_var(--color-line-strong)] transition hover:-translate-y-0.5 hover:text-ink"
    >
      <span className={`px-5 py-2.5 text-sm font-bold ${tone.tint} ${tone.text}`}>
        {book.genre?.name ?? 'Sin categoría'}
      </span>
      <span className="flex flex-1 gap-4 px-5 pt-4.5 pb-5">
        <BookCover book={book} className="w-18 flex-none" />
        <span className="flex min-h-30 min-w-0 flex-1 flex-col gap-1.5">
          <span className="font-display text-[22px] leading-tight font-semibold">{book.title}</span>
          <span className="text-muted">{authorNames(book.authors)}</span>
          <PriceLine book={book} currency={currency} />
        </span>
      </span>
    </Link>
  );
}
