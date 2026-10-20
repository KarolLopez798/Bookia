// Tarjeta del catálogo: franja del género, título, autores y precio de referencia
import { Link } from 'react-router';
import { formatPrice } from '../utils/formatPrice.js';
import { genreTone } from '../utils/genreColors.js';

export const authorNames = (authors) => authors.map((author) => author.name).join(', ');

export function BookCard({ book, currency, catalogSearch = '' }) {
  const tone = genreTone(book.genre?.slug);
  return (
    <Link
      to={`/books/${book.id}`}
      state={{ catalogSearch }}
      className="flex flex-col overflow-hidden rounded-[20px] border border-line bg-white text-ink no-underline shadow-[0_2px_0_var(--color-line-strong)] transition hover:-translate-y-0.5 hover:text-ink"
    >
      <span className={`px-5 py-2.5 text-sm font-bold ${tone.tint} ${tone.text}`}>
        {book.genre?.name ?? 'Sin género'}
      </span>
      <span className="flex min-h-30 flex-1 flex-col gap-1.5 px-5 pt-4.5 pb-5">
        <span className="font-display text-[22px] leading-tight font-semibold">{book.title}</span>
        <span className="text-muted">{authorNames(book.authors)}</span>
        <span className="mt-auto text-lg font-bold">{formatPrice(book.price_cents, currency)}</span>
      </span>
    </Link>
  );
}
