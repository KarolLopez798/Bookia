// Catálogo (/books, US2): búsqueda y, en un menú desplegable, categoría, autor, disponibilidad y
// precio, todo en la URL; rejilla, paginación y estado vacío con acciones sugeridas (FR-010,
// FR-011 y FR-013)
import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';
import { BookCard } from '../components/BookCard.jsx';
import { CatalogFilters } from '../components/CatalogFilters.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { SearchBar } from '../components/SearchBar.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useBooks } from '../hooks/useBooks.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { useGenres } from '../hooks/useGenres.js';

export const OUTLINE_BUTTON =
  'inline-flex min-h-11.5 items-center rounded-full border-2 border-navy bg-white px-5.5 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy';

export function CatalogPage() {
  const catalog = useBooks();
  const { q, page, data, loading, error, hasFilters, setParams, clearFilters, reload } = catalog;
  const { genres, error: genresError } = useGenres();
  const currency = useCurrency();
  const location = useLocation();

  const handleSearch = useCallback(
    (term) => setParams({ q: term }, { replace: true }),
    [setParams],
  );
  const total = data?.total ?? 0;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-7 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-4xl leading-tight font-semibold sm:text-[44px]">
          Catálogo
        </h1>
        {data && (
          <p className="text-muted">
            {total} {total === 1 ? 'libro' : 'libros'}
          </p>
        )}
      </div>

      <search aria-label="Búsqueda y filtros del catálogo">
        <CatalogFilters
          catalog={catalog}
          genres={genres}
          genresError={genresError}
          setParams={setParams}
        >
          <SearchBar value={q} onSearch={handleSearch} />
        </CatalogFilters>
      </search>

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className={OUTLINE_BUTTON}>
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading ? (
        <SkeletonCards />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No hay libros que coincidan"
          description="Prueba con otro título o autor, cambia los filtros o explora las categorías."
          action={
            <div className="flex flex-wrap justify-center gap-2.5">
              {hasFilters && (
                <button type="button" onClick={clearFilters} className={OUTLINE_BUTTON}>
                  Limpiar filtros
                </button>
              )}
              <Link to="/categories" className={OUTLINE_BUTTON}>
                Explorar categorías
              </Link>
            </div>
          }
        />
      ) : (
        <>
          <section
            aria-label="Libros"
            className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5"
          >
            {data.items.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                currency={currency}
                catalogSearch={location.search}
              />
            ))}
          </section>
          <Pagination
            page={page}
            totalPages={data.total_pages}
            onChange={(nextPage) => setParams({ page: nextPage })}
          />
        </>
      )}
    </div>
  );
}
