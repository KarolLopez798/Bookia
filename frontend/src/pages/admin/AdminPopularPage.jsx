// Sección Populares del panel (/admin/popular; FR-051, US8 escenario 5): los libros con su número
// de favoritos activos, en el orden del ranking público (GET /rankings/popular)
import { useCallback } from 'react';
import { Link } from 'react-router';
import { authorNames } from '../../components/BookCard.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ErrorMessage } from '../../components/ErrorMessage.jsx';
import { Pagination } from '../../components/Pagination.jsx';
import { useAdminList } from '../../hooks/useAdminList.js';
import { listPopular } from '../../services/rankingsService.js';

const CELL = 'px-4.5 py-3 align-top';

export function AdminPopularPage() {
  const fetchPage = useCallback(({ page }) => listPopular({ page }), []);
  const { page, data, loading, error, setPage, reload } = useAdminList(fetchPage);

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-5 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-[40px] leading-tight font-semibold">Populares</h1>
      <p className="text-muted">
        Libros ordenados por favoritos activos y, con empate, por título.
      </p>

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
          Cargando populares…
        </p>
      ) : data.items.length === 0 ? (
        <EmptyState title="Ningún libro tiene favoritos todavía" />
      ) : (
        <>
          <div className="overflow-x-auto rounded-[20px] border border-line bg-white">
            <table className="w-full min-w-120 border-collapse text-left">
              <caption className="sr-only">Libros por número de favoritos</caption>
              <thead className="bg-table-head text-sm">
                <tr>
                  <th scope="col" className={CELL}>
                    Posición
                  </th>
                  <th scope="col" className={CELL}>
                    Libro
                  </th>
                  <th scope="col" className={`${CELL} text-right`}>
                    Favoritos
                  </th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((book, index) => (
                  <tr key={book.id} className="border-t border-line">
                    <td className={`${CELL} tabular-nums`}>
                      {(page - 1) * data.limit + index + 1}
                    </td>
                    <td className={CELL}>
                      <Link to={`/books/${book.id}`} className="font-semibold">
                        {book.title}
                      </Link>
                      <span className="block text-sm text-muted">{authorNames(book.authors)}</span>
                    </td>
                    <td className={`${CELL} text-right font-bold tabular-nums`}>
                      {book.favorites_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
