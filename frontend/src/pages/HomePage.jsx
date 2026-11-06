// Página principal (FR-009): búsqueda, selector de categorías y las secciones Mejor calificados,
// Populares y Novedades (M6: los dos rankings, con su cifra y su estado vacío)
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { BOOK_GRID, BookCard } from '../components/BookCard.jsx';
import { CategorySelect } from '../components/CategorySelect.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { SearchBar } from '../components/SearchBar.jsx';
import { SkeletonCards } from '../components/SkeletonCards.jsx';
import { useCurrency } from '../hooks/useCurrency.js';
import { useGenres } from '../hooks/useGenres.js';
import { useMinTopRatedUsers } from '../hooks/useMinTopRatedUsers.js';
import { listBooks } from '../services/booksService.js';
import { listPopular, listTopRated } from '../services/rankingsService.js';
import { favoritesStat, ratingStat } from '../utils/rankingStats.js';
import { OUTLINE_BUTTON } from './CatalogPage.jsx';
import { POPULAR_EMPTY } from './PopularPage.jsx';
import { topRatedEmpty } from './TopRatedPage.jsx';

export const HOME_SECTION_SIZE = 6;

const loadNewest = () => listBooks({ sort: 'newest', limit: HOME_SECTION_SIZE });
const loadTopRated = () => listTopRated({ limit: HOME_SECTION_SIZE });
const loadPopular = () => listPopular({ limit: HOME_SECTION_SIZE });

/** Los primeros libros de una sección; `load` es una función estable del módulo. */
function useSectionBooks(load) {
  const [state, setState] = useState({ books: null, error: null });
  useEffect(() => {
    let active = true;
    load()
      .then((result) => active && setState({ books: result.items, error: null }))
      .catch((error) => active && setState({ books: null, error }));
    return () => {
      active = false;
    };
  }, [load]);
  return state;
}

function SectionBooks({ state, currency, empty, statOf }) {
  if (state.error) return <ErrorMessage>{state.error.message}</ErrorMessage>;
  if (!state.books) return <SkeletonCards />;
  if (state.books.length === 0) return empty;
  return (
    <div className={BOOK_GRID}>
      {state.books.map((book) => (
        <BookCard key={book.id} book={book} currency={currency} stat={statOf?.(book)} />
      ))}
    </div>
  );
}

function HomeSection({ id, title, moreTo, children }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={id} className="font-display text-[28px] font-medium">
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
  const newest = useSectionBooks(loadNewest);
  const topRated = useSectionBooks(loadTopRated);
  const popular = useSectionBooks(loadPopular);
  const minUsers = useMinTopRatedUsers();
  const search = useCallback(
    (term) => term && navigate(`/books?q=${encodeURIComponent(term)}`),
    [navigate],
  );

  return (
    <div className="mx-auto flex max-w-290 flex-col gap-10 px-4 pt-9 pb-16 sm:px-6">
      <div className="flex flex-col gap-5 rounded-lg bg-navy px-6 py-8 text-white sm:px-9">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-4xl leading-tight font-medium sm:text-[46px]">
            Encuentra tu próximo libro en Huauchinango
          </h1>
          <p className="font-display text-lg text-paper">Historias para ti. Librerías de aquí.</p>
        </div>
        <search
          aria-label="Buscar libros"
          className="flex flex-wrap items-end gap-3 rounded-lg bg-white p-4 text-ink"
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

      <HomeSection
        id="top-rated-title"
        title="Mejor calificados"
        moreTo={topRated.books?.length ? '/rankings/top' : null}
      >
        <SectionBooks
          state={topRated}
          currency={currency}
          statOf={ratingStat}
          empty={<EmptyState {...topRatedEmpty(minUsers)} action={exploreAction} />}
        />
      </HomeSection>

      <HomeSection
        id="popular-title"
        title="Populares"
        moreTo={popular.books?.length ? '/rankings/popular' : null}
      >
        <SectionBooks
          state={popular}
          currency={currency}
          statOf={favoritesStat}
          empty={<EmptyState {...POPULAR_EMPTY} action={exploreAction} />}
        />
      </HomeSection>

      <HomeSection id="newest-title" title="Novedades" moreTo="/books">
        <SectionBooks
          state={newest}
          currency={currency}
          empty={<EmptyState title="Todavía no hay libros en el catálogo" />}
        />
      </HomeSection>
    </div>
  );
}
