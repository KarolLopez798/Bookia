// Catálogo público (historia 1): búsqueda, filtro por género, rejilla y paginación
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { BookCard } from '../components/BookCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { GenreFilter } from '../components/GenreFilter.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { SearchBar } from '../components/SearchBar.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useBooks } from '../hooks/useBooks.js';
import { useCurrency } from '../hooks/useCurrency.js';
import { listGenres } from '../services/configService.js';

const OUTLINE_BUTTON =
  'min-h-11.5 rounded-full border-2 border-navy bg-white px-5.5 font-bold text-navy hover:bg-navy/5';

function useGenres() {
  const [genres, setGenres] = useState([]);
  const [error, setError] = useState(null);
  useEffect(() => {
    let active = true;
    listGenres()
      .then((result) => active && setGenres(result))
      .catch((loadError) => active && setError(loadError));
    return () => {
      active = false;
    };
  }, []);
  return { genres, error };
}

export function CatalogPage() {
  const { q, genre, page, data, loading, error, hasFilters, setParams, clearFilters, reload } =
    useBooks();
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

      <search className="flex flex-wrap gap-3">
        <SearchBar value={q} onSearch={handleSearch} />
        {genresError ? (
          <p className="text-sm text-muted">No se pudieron cargar los géneros.</p>
        ) : (
          <GenreFilter
            genres={genres}
            selected={genre}
            onSelect={(slug) => setParams({ genre: slug })}
          />
        )}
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
          description="Prueba con otro título, autor o género."
          action={
            hasFilters && (
              <button type="button" onClick={clearFilters} className={OUTLINE_BUTTON}>
                Limpiar filtros
              </button>
            )
          }
        />
      ) : (
        <>
          <section
            aria-label="Libros"
            className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5"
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
