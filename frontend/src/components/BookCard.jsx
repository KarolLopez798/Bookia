// Tarjeta del catálogo: portada, categoría, título, autores y precio «desde» o aviso de
// indisponibilidad (FR-011). Nunca muestra el precio de referencia (FR-018). El botón de favorito
// (M5) va fuera del enlace, en la esquina, para no anidar controles interactivos. En los rankings
// (M6), `stat` muestra la cifra que decide el orden
import { Link } from 'react-router';
import { formatPrice } from '../utils/formatPrice.js';
import { genreTone } from '../utils/genreColors.js';
import { BookCover } from './BookCover.jsx';
import { FavoriteButton } from './FavoriteButton.jsx';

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

/** `onFavoriteChange(isFavorite)`: aviso tras marcar o quitar el favorito (Mis favoritos). */
export function BookCard({ book, currency, catalogSearch = '', onFavoriteChange, stat }) {
  const tone = genreTone(book.genre?.slug);
  return (
    <article className="relative flex flex-col overflow-visible rounded-[20px] border border-line bg-white shadow-[0_2px_0_var(--color-line-strong)] transition hover:-translate-y-0.5">
      <Link
        to={`/books/${book.id}`}
        state={{ catalogSearch }}
        className="flex flex-1 flex-col overflow-hidden rounded-[20px] text-ink no-underline hover:text-ink"
      >
        <span
          className={`flex min-h-11 items-center py-2.5 pr-14 pl-5 text-sm font-bold ${tone.tint} ${tone.text}`}
        >
          {book.genre?.name ?? 'Sin categoría'}
        </span>
        <span className="flex flex-1 gap-4 px-5 pt-4.5 pb-5">
          <BookCover book={book} className="w-18 flex-none" />
          <span className="flex min-h-30 min-w-0 flex-1 flex-col gap-1.5">
            <span className="font-display text-[22px] leading-tight font-semibold">
              {book.title}
            </span>
            <span className="text-muted">{authorNames(book.authors)}</span>
            {stat && <span className="text-[15px] font-bold text-accent-dark">{stat}</span>}
            <PriceLine book={book} currency={currency} />
          </span>
        </span>
      </Link>
      <span className="absolute top-0 right-1">
        <FavoriteButton book={book} variant="icon" onChange={onFavoriteChange} />
      </span>
    </article>
  );
}
