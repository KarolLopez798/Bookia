// Selector de autores (varios, en orden) o editorial (uno) con búsqueda y alta en línea:
// "Crear autor «…»" lo crea al momento con POST y lo deja seleccionado (decisión del incremento 3).
// Sin create solo busca y elige (selector de libros del inventario, incremento 4).
// Es un combobox de ARIA con su listbox (H4 de la validación de M7): las flechas recorren las
// sugerencias sin sacar el foco del campo, Intro elige y Esc cierra la lista; con la lista
// cerrada, Esc vacía el campo, y con el campo vacío deja pasar Esc (por ejemplo, para cerrar el
// menú de filtros del catálogo). Una región role=status anuncia cuántos resultados hay
import { useEffect, useId, useRef, useState } from 'react';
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
  const listId = `${id}-list`;
  const optionId = (index) => `${id}-option-${index}`;
  const listRef = useRef(null);
  const [text, setText] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [actionError, setActionError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [open, setOpen] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);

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

  // Cada búsqueda nueva empieza sin opción activa
  useEffect(() => setActiveIndex(-1), [term, results]);

  // La opción activa siempre a la vista (scrollIntoView no existe en jsdom)
  useEffect(() => {
    if (activeIndex < 0) return;
    listRef.current?.querySelector(`#${CSS.escape(optionId(activeIndex))}`)?.scrollIntoView?.({
      block: 'nearest',
    });
    // optionId depende solo del id estable del componente
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeIndex]);

  function choose(entity) {
    onChange(multiple ? [...value, entity] : entity);
    setText('');
    setActionError(null);
  }

  function remove(entity) {
    onChange(multiple ? value.filter((item) => item.id !== entity.id) : null);
  }

  async function handleCreate() {
    if (creating) return;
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
  const showCreate = Boolean(create) && Boolean(term) && !searching && !exactMatch;
  // Las sugerencias y, al final, «Crear …»: todas se recorren con las flechas
  const choices = [
    ...options.map((item) => ({ key: item.id, label: item.name, pick: () => choose(item) })),
    ...(showCreate
      ? [
          {
            key: 'create',
            label: creating ? 'Creando…' : `${createLabel} «${term}»`,
            pick: handleCreate,
            create: true,
          },
        ]
      : []),
  ];
  const popupShown = canAdd && Boolean(term) && open;
  const listShown = popupShown && choices.length > 0;
  const message = error ?? actionError?.message;
  const describedBy = [message && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ');

  let announcement = '';
  if (canAdd && term && !searching) {
    const plural = options.length === 1 ? 'resultado' : 'resultados';
    announcement = options.length
      ? `${options.length} ${plural} para «${term}». Usa las flechas para elegir.`
      : `No hay coincidencias para «${term}».`;
    if (showCreate) announcement += ` Puedes crear «${term}».`;
  }

  function move(step) {
    if (!choices.length) return;
    setOpen(true);
    setActiveIndex((current) => {
      if (current < 0) return step > 0 ? 0 : choices.length - 1;
      return (current + step + choices.length) % choices.length;
    });
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      move(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && listShown && activeIndex >= 0) {
      // Elegir una sugerencia no envía el formulario que contiene el selector
      event.preventDefault();
      choices[activeIndex].pick();
    } else if (event.key === 'Escape' && (listShown || text)) {
      // Primero se cierra la lista; después se vacía el campo. Con el campo vacío, Esc sigue su
      // camino (por ejemplo, cierra el menú de filtros del catálogo)
      event.stopPropagation();
      if (listShown) {
        setOpen(false);
        setActiveIndex(-1);
      } else setText('');
    }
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
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={listShown}
            aria-controls={listShown ? listId : undefined}
            aria-activedescendant={
              listShown && activeIndex >= 0 ? optionId(activeIndex) : undefined
            }
            value={text}
            maxLength={200}
            autoComplete="off"
            aria-invalid={message ? true : undefined}
            aria-describedby={describedBy || undefined}
            onChange={(event) => {
              setText(event.target.value);
              setOpen(true);
              setActionError(null);
            }}
            onKeyDown={handleKeyDown}
            className="min-h-9 min-w-40 flex-1 bg-transparent px-1 text-base text-ink outline-none"
          />
        )}
      </div>

      {popupShown && (
        <div className="flex flex-col overflow-hidden rounded-[14px] border border-line bg-white shadow-[0_8px_20px_rgba(15,23,42,0.12)]">
          {searching && <span className="px-4 py-2.5 text-sm text-muted">Buscando…</span>}
          {!searching && options.length === 0 && (
            <span className="px-4 py-2.5 text-sm text-muted">Sin coincidencias</span>
          )}
          {listShown && (
            <ul ref={listRef} id={listId} role="listbox" aria-label={label}>
              {choices.map((choice, index) => (
                <li
                  key={choice.key}
                  id={optionId(index)}
                  role="option"
                  aria-selected={index === activeIndex}
                  aria-disabled={choice.create && creating ? true : undefined}
                  // El foco se queda en el campo al pulsar con el ratón
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={choice.pick}
                  className={`flex min-h-11 cursor-pointer items-center gap-2 border-t border-line px-4 first:border-t-0 hover:bg-paper ${
                    choice.create ? 'bg-accent-soft font-bold text-accent-dark' : ''
                  } ${index === activeIndex ? 'outline-2 -outline-offset-2 outline-navy' : ''}`}
                >
                  {choice.create && <PlusIcon weight="duotone" size={18} aria-hidden="true" />}
                  {choice.label}
                </li>
              ))}
            </ul>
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
