// Sección Reseñas del panel (/admin/reviews; FR-051, US8 escenario 4): por libro, el promedio,
// los lectores contados y el total de reseñas, con búsqueda, orden y comentarios desplegables
import { useCallback, useState } from 'react';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { ReviewStatsRow } from '../../components/ReviewStatsRow.jsx';
import { SearchBar } from '../../components/SearchBar.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { getReviewStats } from '../../services/adminStatsService.js';

const SORTS = [
  { value: 'reviews', label: 'Más reseñas' },
  { value: 'rating', label: 'Mejor promedio' },
  { value: 'title', label: 'Título' },
];

export function ReviewStatsPage() {
  const [sort, setSort] = useState('reviews');
  const fetchPage = useCallback(({ q, page }) => getReviewStats({ q, sort, page }), [sort]);
  const { q, page, data, loading, error, setQuery, setPage, reload } = useAdminList(fetchPage);

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Reseñas</h1>
      <p className="text-muted">
        Por libro: el promedio con la reseña más reciente de cada lector, los lectores que cuentan y
        el total de reseñas visibles.
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <SearchBar value={q} onSearch={setQuery} />
        <label className="flex flex-[1_1_200px] flex-col gap-1.5 text-sm font-bold">
          Ordenar por
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value);
              setPage(1);
            }}
            className="min-h-12.5 rounded-full border-2 border-navy bg-white px-4 text-base font-normal"
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <ErrorMessage
          action={
            <button type="button" onClick={reload} className="font-bold underline">
              Reintentar
            </button>
          }
        >
          {error.message}
        </ErrorMessage>
      ) : loading && !data ? (
        <p role="status" className="text-muted">
          Cargando reseñas…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState
          title={q ? 'Ningún libro con reseñas coincide con la búsqueda' : 'Todavía no hay reseñas'}
        />
      ) : (
        <>
          <ul className="flex flex-col gap-3">
            {data.items.map((row) => (
              <ReviewStatsRow key={row.book.id} row={row} />
            ))}
          </ul>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
