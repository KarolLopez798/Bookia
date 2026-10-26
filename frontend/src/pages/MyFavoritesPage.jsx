// «Mis favoritos» del lector (FR-039; US5 escenarios 1, 2 y 5): sus libros con la disponibilidad
// actual. Al quitar un favorito desde aquí, la lista se actualiza
import { ArrowLeftIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { BookCard } from '../components/BookCard.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useCurrency } from '../hooks/useCurrency.js';
import { useMyFavorites } from '../hooks/useFavorites.js';
import { OUTLINE_BUTTON } from './CatalogPage.jsx';

export function MyFavoritesPage() {
  const { page, setPage, data, error, reload } = useMyFavorites();
  const currency = useCurrency();
  const total = data?.total ?? 0;

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-8 pb-16 sm:px-6">
      <Link to="/me" className="flex min-h-6 items-center gap-1.5 self-start text-sm font-bold">
        <ArrowLeftIcon weight="duotone" size={18} aria-hidden="true" />
        Volver a mi perfil
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[34px] leading-tight font-semibold sm:text-[40px]">
          Mis favoritos
        </h1>
        {data && total > 0 && (
          <p className="text-muted">
            {total} {total === 1 ? 'libro' : 'libros'}
          </p>
        )}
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
        <SkeletonCards label="Cargando tus favoritos…" />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="Todavía no tienes favoritos"
          description="Marca con el corazón los libros que quieras recordar y aparecerán aquí."
          action={
            <Link to="/books" className={OUTLINE_BUTTON}>
              Explorar el catálogo
            </Link>
          }
        />
      ) : (
        <>
          <section
            aria-label="Libros favoritos"
            className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5"
          >
            {data.items.map((book) => (
              <BookCard
                key={book.id}
                book={book}
                currency={currency}
                onFavoriteChange={(isFavorite) => !isFavorite && reload()}
              />
            ))}
          </section>
          <Pagination page={page} totalPages={data.total_pages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
