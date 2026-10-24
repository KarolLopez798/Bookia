// Página de un ranking público (T095): Populares o Mejor calificados, paginada, con la cifra que
// decide el orden en cada tarjeta y su estado vacío
import { Link } from 'react-router';
import { BookCard } from '../components/BookCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useCurrency } from '../hooks/useCurrency.js';
import { usePagedResource } from '../hooks/usePagedResource.js';
import { OUTLINE_BUTTON } from './CatalogPage.jsx';

/**
 * @param {object} props
 * @param {(params: {page: number}) => Promise<object>} props.fetchPage función estable del servicio
 * @param {(book: object) => string} props.statOf texto de la cifra del ranking
 * @param {{title: string, description: string}} props.empty estado vacío
 */
export function RankingPage({ title, intro, fetchPage, statOf, empty }) {
  const { page, setPage, data, error, reload } = usePagedResource(fetchPage);
  const currency = useCurrency();

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[40px]">
          {title}
        </h1>
        <p className="text-muted">{intro}</p>
      </div>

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
      ) : !data ? (
        <SkeletonCards label="Cargando el ranking…" />
      ) : data.items.length === 0 ? (
        <EmptyState
          title={empty.title}
          description={empty.description}
          action={
            <Link to="/books" className={OUTLINE_BUTTON}>
              Explorar el catálogo
            </Link>
          }
        />
      ) : (
        <>
          <ol
            aria-label={title}
            className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5"
          >
            {data.items.map((book) => (
              <li key={book.id} className="flex flex-col">
                <BookCard book={book} currency={currency} stat={statOf(book)} />
              </li>
            ))}
          </ol>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
