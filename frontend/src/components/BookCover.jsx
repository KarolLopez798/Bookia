// Portada del libro (FR-012) o una genérica si no tiene o la imagen no carga (research V2-R16)
import { BookOpenIcon } from '@phosphor-icons/react';
import { useState } from 'react';

export function BookCover({ book, className = '' }) {
  const [failed, setFailed] = useState(false);
  const base = `aspect-[2/3] overflow-hidden rounded-xl ${className}`;

  if (!book.cover_url || failed) {
    return (
      <span
        role="img"
        aria-label={`Portada genérica de ${book.title}`}
        className={`${base} flex items-center justify-center bg-navy/8 text-navy`}
      >
        <BookOpenIcon weight="duotone" size={40} aria-hidden="true" />
      </span>
    );
  }
  return (
    <img
      src={book.cover_url}
      alt={`Portada de ${book.title}`}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${base} object-cover`}
    />
  );
}
