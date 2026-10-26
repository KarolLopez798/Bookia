// Aviso de posibles duplicados al dar de alta un libro (FR-016): nunca fusiona; la persona elige
// un libro existente o confirma que el suyo es distinto. Al aparecer recibe el foco: el libro no
// se ha guardado y quien usa teclado o lector de pantalla tiene que enterarse (H5)
import { WarningIcon } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';
import { focusElement } from '../utils/focus.js';
import { authorNames } from './BookCard.jsx';

const MATCH_LABELS = {
  isbn: 'Mismo ISBN',
  exact: 'Mismo título y autor',
  similar: 'Título parecido',
};

export function BookDuplicatesNotice({ candidates, useLabel, onUse, onConfirmDistinct, busy }) {
  const headingRef = useRef(null);
  useEffect(() => {
    focusElement(headingRef.current);
  }, [candidates]);

  return (
    <section
      aria-labelledby="duplicates-title"
      className="flex flex-col gap-3 rounded-[20px] border-2 border-accent-line bg-accent-soft p-5"
    >
      <h2
        id="duplicates-title"
        ref={headingRef}
        className="flex items-center gap-2 text-lg font-bold"
      >
        <WarningIcon weight="duotone" size={22} aria-hidden="true" />
        Puede que este libro ya esté en el catálogo
      </h2>
      <ul className="flex flex-col gap-2">
        {candidates.map(({ match, book }) => (
          <li
            key={book.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-white px-4 py-3"
          >
            <span className="min-w-0">
              <span className="block font-semibold">{book.title}</span>
              <span className="text-sm text-muted">
                {authorNames(book.authors)} · {MATCH_LABELS[match] ?? match}
                {book.isbn && ` · ISBN ${book.isbn}`}
              </span>
            </span>
            <button
              type="button"
              onClick={() => onUse(book)}
              aria-label={`${useLabel}: ${book.title}`}
              className="min-h-10 rounded-full border-2 border-navy bg-white px-3.5 font-bold text-navy hover:bg-navy/5"
            >
              {useLabel}
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={onConfirmDistinct}
        disabled={busy}
        className="min-h-11 self-start rounded-full bg-navy px-5 font-bold text-white disabled:opacity-70"
      >
        Es un libro distinto: guardarlo
      </button>
    </section>
  );
}
