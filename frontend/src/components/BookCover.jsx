// Portada del libro (FR-012) o una genérica si no tiene o la imagen no carga (research V2-R16). La
// genérica es marfil, con el símbolo dorado arriba y el título en Lora abajo, lejos del favorito de la
// tarjeta (encuesta de D4); el texto se adapta al ancho: 80 px en el formulario, 128 px en la ficha
import { useState } from 'react';
import bookSymbol from '../assets/brand/book-symbol.svg';

export function BookCover({ book, className = '' }) {
  const [failed, setFailed] = useState(false);
  const base = `aspect-[2/3] overflow-hidden rounded-xs ${className}`;

  if (!book.cover_url || failed) {
    return (
      <span
        role="img"
        aria-label={`Portada genérica de ${book.title}`}
        className={`${base} @container flex flex-col justify-between gap-2 bg-paper p-2.5 text-ink ring-1 ring-line ring-inset`}
      >
        <img src={bookSymbol} width="24" height="18" alt="" className="flex-none" />
        <span className="line-clamp-5 font-display text-xs leading-snug font-medium wrap-anywhere @[100px]:text-sm @[160px]:text-[22px]">
          {book.title}
        </span>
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
