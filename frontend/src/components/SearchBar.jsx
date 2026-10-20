// Buscador por título o autor: aplica la búsqueda 300 ms después de dejar de escribir (T050)
import { useEffect, useId, useState } from 'react';
import { MagnifyingGlassIcon } from '@phosphor-icons/react';

export const SEARCH_DEBOUNCE_MS = 300;
const MAX_SEARCH_LENGTH = 100; // límite de q en la API

export function SearchBar({ value, onSearch, label = 'Buscar por título o autor' }) {
  const id = useId();
  const [text, setText] = useState(value);

  // Si la URL cambia desde fuera (Atrás o "Limpiar filtros"), el campo se actualiza
  useEffect(() => setText(value), [value]);

  useEffect(() => {
    if (text.trim() === value) return undefined;
    const timer = setTimeout(() => onSearch(text.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, value, onSearch]);

  return (
    <div className="flex flex-[999_1_360px] flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <span className="flex min-h-12.5 items-center gap-2 rounded-full border-2 border-navy bg-white px-4.5 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent">
        <MagnifyingGlassIcon
          weight="duotone"
          size={20}
          className="flex-none text-navy"
          aria-hidden="true"
        />
        <input
          id={id}
          type="search"
          value={text}
          maxLength={MAX_SEARCH_LENGTH}
          placeholder="Ej. Cien años, Rulfo…"
          onChange={(event) => setText(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-ink outline-none"
        />
      </span>
    </div>
  );
}
