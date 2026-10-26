// Filtros del catálogo en un menú desplegable junto a la búsqueda (petición del usuario del
// 2026-10-26). El botón dice cuántos filtros hay activos, así que se sabe que la lista está
// filtrada aunque el menú esté cerrado. El panel se abre debajo de la fila de búsqueda, a todo el
// ancho, en vez de flotar: cabe en cualquier pantalla y el selector de autores no se corta. Los
// filtros se siguen aplicando al momento y quedan en la URL; Esc cierra y devuelve el foco
import { FunnelIcon } from '@phosphor-icons/react';
import { useId, useRef, useState } from 'react';
import { AuthorFilter } from './AuthorFilter.jsx';
import { AvailabilityToggle } from './AvailabilityToggle.jsx';
import { CategorySelect } from './CategorySelect.jsx';
import { PriceRangeFilter } from './PriceRangeFilter.jsx';

/** Filtros activos (sin la búsqueda por texto); el rango de precio cuenta como uno. */
export function countActiveFilters({ genre, author_id, available, min_price, max_price }) {
  return [genre, author_id, available === 'true', min_price || max_price].filter(Boolean).length;
}

// Vaciar un parámetro lo quita de la URL; la búsqueda por texto se conserva
const NO_FILTERS = {
  genre: '',
  author_id: '',
  author_name: '',
  available: '',
  min_price: '',
  max_price: '',
};

export function CatalogFilters({ catalog, genres, genresError, setParams, children }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const buttonRef = useRef(null);
  const active = countActiveFilters(catalog);
  const author = catalog.author_id ? { id: catalog.author_id, name: catalog.author_name } : null;

  function close() {
    setOpen(false);
    buttonRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        {children}
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={
            active ? `Filtros: ${active} ${active === 1 ? 'activo' : 'activos'}` : 'Filtros'
          }
          onClick={() => setOpen((current) => !current)}
          className="inline-flex min-h-12.5 items-center gap-2 rounded-full border-2 border-navy bg-white px-5 font-bold text-navy hover:bg-navy/5"
        >
          <FunnelIcon weight="duotone" size={20} aria-hidden="true" />
          Filtros{active > 0 && ` (${active})`}
        </button>
      </div>

      <div
        id={panelId}
        hidden={!open}
        onKeyDown={(event) => event.key === 'Escape' && close()}
        className="flex flex-col gap-4 rounded-[20px] border border-line bg-white p-5"
      >
        {open && (
          <>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
              {genresError ? (
                <p className="text-sm text-muted">No se pudieron cargar las categorías.</p>
              ) : (
                <CategorySelect
                  genres={genres}
                  value={catalog.genre}
                  onChange={(slug) => setParams({ genre: slug })}
                  className="flex-[1_1_240px]"
                />
              )}
              <div className="min-w-0 flex-[1_1_260px]">
                <AuthorFilter
                  value={author}
                  onChange={(chosen) =>
                    setParams({ author_id: chosen?.id, author_name: chosen?.name })
                  }
                />
              </div>
            </div>
            <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
              <PriceRangeFilter
                min={catalog.min_price}
                max={catalog.max_price}
                onApply={(range) => setParams(range)}
              />
              <AvailabilityToggle
                checked={catalog.available === 'true'}
                onChange={(checked) => setParams({ available: checked ? 'true' : '' })}
              />
            </div>
            <div className="flex flex-wrap gap-2.5">
              {active > 0 && (
                <button
                  type="button"
                  onClick={() => setParams(NO_FILTERS)}
                  className="min-h-10.5 rounded-full px-4 font-bold text-navy underline hover:bg-navy/5"
                >
                  Limpiar filtros
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="min-h-10.5 rounded-full px-4 font-bold text-navy hover:bg-navy/5"
              >
                Cerrar filtros
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
