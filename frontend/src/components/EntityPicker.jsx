// Selector de autores (varios, en orden) o editorial (uno) con búsqueda y alta en línea:
// "Crear autor «…»" lo crea al momento con POST y lo deja seleccionado (decisión del incremento 3).
// Sin create solo busca y elige (selector de libros del inventario, incremento 4).
// Una región role=status oculta anuncia cuántos resultados hay (H4 de la validación de M7).
import { useEffect, useId, useState } from 'react';
import { PlusIcon, WarningCircleIcon, XIcon } from '@phosphor-icons/react';
import { SEARCH_DEBOUNCE_MS } from './SearchBar.jsx';

const normalize = (text) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();

export function EntityPicker({
  label,
  multiple = false,
  value,
  onChange,
  search,
  create,
  createLabel,
  error,
  hint,
  maxItems = Infinity,
}) {
  const id = useId();
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [creating, setCreating] = useState(false);

  const selected = multiple ? value : value ? [value] : [];
  const term = text.trim();
  const canAdd = multiple ? selected.length < maxItems : selected.length === 0;

  useEffect(() => {
    if (!term) {
      setResults([]);
      return undefined;
    }
    let active = true;
    const timer = setTimeout(() => {
      setSearching(true);
      search({ q: term })
        .then((page) => active && setResults(page.items))
        .catch((searchError) => active && setActionError(searchError))
        .finally(() => active && setSearching(false));
    }, SEARCH_DEBOUNCE_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, search]);

  function choose(entity) {
    onChange(multiple ? [...value, entity] : entity);
    setText('');
    setActionError(null);
  }

  function remove(entity) {
    onChange(multiple ? value.filter((item) => item.id !== entity.id) : null);
  }

  async function handleCreate() {
    setCreating(true);
    setActionError(null);
    try {
      choose(await create(term));
    } catch (createError) {
      setActionError(createError);
    } finally {
      setCreating(false);
    }
  }

  const selectedIds = new Set(selected.map((item) => item.id));
  const options = results.filter((item) => !selectedIds.has(item.id));
  const exactMatch = results.some((item) => normalize(item.name) === normalize(term));
  const message = error ?? actionError?.message;
  const describedBy = [message && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');
  const plural = options.length === 1 ? 'resultado' : 'resultados';
  let announcement = '';
  if (canAdd && term && !searching) {
    announcement = options.length
      ? `${options.length} ${plural} para «${term}». Pulsa Tab para elegir.`
      : `No hay coincidencias para «${term}».`;
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      <div
        className={`flex min-h-12 flex-wrap items-center gap-2 rounded-[14px] border-2 px-2.5 py-1.5 focus-within:border-navy focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-accent ${
          message ? 'border-danger bg-red-50' : 'border-field bg-white'
        }`}
      >
        {selected.map((item) => (
          <span
            key={item.id}
            className="inline-flex items-center gap-1.5 rounded-full bg-chip py-1 pr-1.5 pl-3 text-[15px] font-semibold"
          >
            {item.name}
            <button
              type="button"
              onClick={() => remove(item)}
              aria-label={`Quitar ${item.name}`}
              className="flex size-7 items-center justify-center rounded-full hover:bg-white/70"
            >
              <XIcon weight="duotone" size={14} aria-hidden="true" />
            </button>
          </span>
        ))}
        {canAdd && (
          <input
            id={id}
            type="text"
            value={text}
            maxLength={200}
            autoComplete="off"
            aria-invalid={message ? true : undefined}
            aria-describedby={describedBy || undefined}
            onChange={(event) => {
              setText(event.target.value);
              setActionError(null);
            }}
            onKeyDown={(event) => event.key === 'Escape' && setText('')}
            className="min-h-9 min-w-40 flex-1 bg-transparent px-1 text-base text-ink outline-none"
          />
        )}
      </div>

      {canAdd && term && (
        <div className="flex flex-col overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_8px_20px_rgba(15,23,42,0.12)]">
          {searching && <span className="px-4 py-2.5 text-sm text-muted">Buscando…</span>}
          {!searching && options.length === 0 && (
            <span className="px-4 py-2.5 text-sm text-muted">Sin coincidencias</span>
          )}
          {options.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => choose(item)}
              className="min-h-11 border-t border-line px-4 text-left first:border-t-0 hover:bg-paper"
            >
              {item.name}
            </button>
          ))}
          {create && !searching && !exactMatch && (
            <button
              type="button"
              onClick={handleCreate}
              disabled={creating}
              className="flex min-h-11.5 items-center gap-2 border-t border-line bg-accent-soft px-4 text-left font-bold text-accent-dark disabled:opacity-60"
            >
              <PlusIcon weight="duotone" size={18} aria-hidden="true" />
              {creating ? 'Creando…' : `${createLabel} «${term}»`}
            </button>
          )}
        </div>
      )}

      {/* Siempre presente: solo se anuncian los cambios de una región que ya existía */}
      <span role="status" className="sr-only">
        {announcement}
      </span>

      {hint && (
        <span id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </span>
      )}
      {message && (
        <span
          id={`${id}-error`}
          className="flex items-center gap-1.5 text-sm font-semibold text-danger-fg"
        >
          <WarningCircleIcon weight="duotone" size={18} aria-hidden="true" />
          {message}
        </span>
      )}
    </div>
  );
}
