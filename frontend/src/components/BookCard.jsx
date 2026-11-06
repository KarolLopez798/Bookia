// Tarjeta del catálogo (Figma, lámina 04: portada protagonista y radio de 6 px): portada, categoría,
// título, autores y precio «desde» o aviso de indisponibilidad (FR-011). Nunca muestra el precio de
// referencia (FR-018). «Explorar libro» tiene aspecto de botón, pero es parte del enlace; el botón
// de favorito (M5) va fuera del enlace, sobre la portada, para no anidar controles interactivos.
// En los rankings (M6), `stat` muestra la cifra que decide el orden
import { Link } from 'react-router';
import { formatPrice } from '../utils/formatPrice.js';
import { BookCover } from './BookCover.jsx';
import { FavoriteButton } from './FavoriteButton.jsx';

export const authorNames = (authors) => authors.map((author) => author.name).join(', ');

// Rejilla de tarjetas: dos columnas en el móvil (decisión de D4) y las que quepan a partir de ahí
export const BOOK_GRID =
  'grid grid-cols-2 gap-3 min-[520px]:grid-cols-[repeat(auto-fill,minmax(220px,1fr))] sm:gap-5';

function PriceLine({ book, currency }) {
  if (book.is_available) {
    return (
      <span className="mt-auto pt-1 text-[15px] font-bold sm:text-lg">
        Desde {formatPrice(book.min_price_cents, currency)}
      </span>
    );
  }
  return (
    <span className="mt-auto self-start rounded-full bg-out-bg px-2.5 py-0.5 text-[13px] font-bold text-out-fg sm:px-3 sm:py-1 sm:text-sm">
      Sin existencias
    </span>
  );
}

/** `onFavoriteChange(isFavorite)`: aviso tras marcar o quitar el favorito (Mis favoritos). */
export function BookCard({ book, currency, catalogSearch = '', onFavoriteChange, stat }) {
  return (
    <article className="book-card relative flex h-full min-w-0 flex-col rounded-md border border-line bg-white">
      <Link
        to={`/books/${book.id}`}
        state={{ catalogSearch }}
        className="flex flex-1 flex-col gap-2 rounded-md p-2.5 text-ink no-underline hover:text-ink sm:gap-3 sm:p-3.5"
      >
        <BookCover book={book} className="w-full" />
        <span className="text-xs font-semibold tracking-wider text-muted uppercase">
          {book.genre?.name ?? 'Sin categoría'}
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-display text-base leading-tight font-medium sm:text-xl">
            {book.title}
          </span>
          <span className="text-[13px] text-muted sm:text-[15px]">{authorNames(book.authors)}</span>
          {stat && <span className="text-[13px] font-bold text-ink sm:text-[15px]">{stat}</span>}
          <PriceLine book={book} currency={currency} />
        </span>
        <span className="btn btn-primary btn-sm w-full px-1.5 sm:min-h-12 sm:text-[15px]">
          Explorar libro
        </span>
      </Link>
      <span className="absolute top-3.5 right-3.5 sm:top-5 sm:right-5">
        <FavoriteButton book={book} variant="icon" onChange={onFavoriteChange} />
      </span>
    </article>
  );
}
