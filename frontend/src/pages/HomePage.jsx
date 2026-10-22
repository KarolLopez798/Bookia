// Página principal (FR-009): búsqueda, selector de categorías y las secciones Mejor calificados,
// Populares y Novedades. Los dos rankings se conectan en M6; hasta entonces no hay reseñas ni
// favoritos, así que muestran su estado vacío
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BookCard } from '../components/BookCard.jsx';
import { CategorySelect } from '../components/CategorySelect.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { SearchBar } from '../components/SearchBar.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useCurrency } from '../hooks/useCurrency.js';
import { useGenres } from '../hooks/useGenres.js';
import { listBooks } from '../services/booksService.js';
import { OUTLINE_BUTTON } from './CatalogPage.jsx';

export const HOME_SECTION_SIZE = 6;

function useNewest() {
  const [state, setState] = useState({ books: null, error: null });
  useEffect(() => {
    let active = true;
    listBooks({ sort: 'newest', limit: HOME_SECTION_SIZE })
      .then((result) => active && setState({ books: result.items, error: null }))
      .catch((error) => active && setState({ books: null, error }));
    return () => {
      active = false;
    };
  }, []);
  return state;
}

function HomeSection({ id, title, moreTo, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="font-display text-[28px] font-semibold">
          {title}
        </h2>
        {moreTo && (
          <Link to={moreTo} className="font-bold">
            Ver todos
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

const exploreAction = (
  <Link to="/books" className={OUTLINE_BUTTON}>
    Explorar el catálogo
  </Link>
);

export function HomePage() {
  const navigate = useNavigate();
  const { genres } = useGenres();
  const currency = useCurrency();
  const newest = useNewest();
  const search = useCallback(
    (term) => term && navigate(`/books?q=${encodeURIComponent(term)}`),
    [navigate],
  );

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-10 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-col gap-5 rounded-3xl bg-navy px-6 py-8 text-white sm:px-9">
        <h1 className="font-display text-4xl leading-tight font-semibold sm:text-[46px]">
          Encuentra tu próximo libro en Huauchinango
        </h1>
        <search
          aria-label="Buscar libros"
          className="flex flex-wrap items-end gap-3 rounded-[20px] bg-white p-4 text-ink"
        >
          <SearchBar value="" onSearch={search} />
          <CategorySelect
            genres={genres}
            value=""
            onChange={(slug) => slug && navigate(`/books?genre=${slug}`)}
            className="flex-[1_1_240px]"
          />
        </search>
      </div>

      <HomeSection id="top-rated-title" title="Mejor calificados">
        <EmptyState
          title="Todavía no hay libros mejor calificados"
          description="Aparecerán cuando al menos cinco lectores hayan reseñado un libro."
          action={exploreAction}
        />
      </HomeSection>

      <HomeSection id="popular-title" title="Populares">
        <EmptyState
          title="Todavía no hay libros populares"
          description="Aparecerán cuando los lectores guarden sus libros favoritos."
          action={exploreAction}
        />
      </HomeSection>

      <HomeSection id="newest-title" title="Novedades" moreTo="/books">
        {newest.error ? (
          <ErrorMessage>{newest.error.message}</ErrorMessage>
        ) : !newest.books ? (
          <SkeletonCards />
        ) : newest.books.length === 0 ? (
          <EmptyState title="Todavía no hay libros en el catálogo" />
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-5">
            {newest.books.map((book) => (
              <BookCard key={book.id} book={book} currency={currency} />
            ))}
          </div>
        )}
      </HomeSection>
    </div>
  );
}
