// Catálogo (/books, US2): búsqueda, categoría, autor, disponibilidad y precio en la URL,
// rejilla, paginación y estado vacío con acciones sugeridas (FR-010, FR-011 y FR-013)
import { useCallback } from 'react';
import { Link, useLocation } from 'react-router';
import { AuthorFilter } from '../components/AuthorFilter.jsx';
import { AvailabilityToggle } from '../components/AvailabilityToggle.jsx';
import { BookCard } from '../components/BookCard.jsx';
import { CategorySelect } from '../components/CategorySelect.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { PriceRangeFilter } from '../components/PriceRangeFilter.jsx';
import { SearchBar } from '../components/SearchBar.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useBooks } from '../hooks/useBooks.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { useGenres } from '../hooks/useGenres.js';

export const OUTLINE_BUTTON =
  'inline-flex min-h-11.5 items-center rounded-full border-2 border-navy bg-white px-5.5 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy';

export function CatalogPage() {
  const catalog = useBooks();
  const { q, genre, page, data, loading, error, hasFilters, setParams, clearFilters, reload } =
    catalog;
  const { genres, error: genresError } = useGenres();
  const currency = useCurrency();
  const location = useLocation();

  const handleSearch = useCallback(
    (term) => setParams({ q: term }, { replace: true }),
    [setParams],
  );
  const author = catalog.author_id ? { id: catalog.author_id, name: catalog.author_name } : null;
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

      <search aria-label="Filtros del catálogo" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <SearchBar value={q} onSearch={handleSearch} />
          {genresError ? (
            <p className="text-sm text-muted">No se pudieron cargar las categorías.</p>
          ) : (
            <CategorySelect
              genres={genres}
              value={genre}
              onChange={(slug) => setParams({ genre: slug })}
              className="flex-[1_1_240px]"
            />
          )}
        </div>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-3">
          <div className="min-w-0 flex-[1_1_260px]">
            <AuthorFilter
              value={author}
              onChange={(chosen) => setParams({ author_id: chosen?.id, author_name: chosen?.name })}
            />
          </div>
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
