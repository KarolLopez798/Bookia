// Categorías (menú «Categorías»): cada una lleva al catálogo filtrado
import { Link } from 'react-router';
import { ErrorMessage } from '../components/ErrorMessage.jsx';
import { useGenres } from '../hooks/useGenres.js';

export function CategoriesPage() {
  const { genres, error } = useGenres();
  return (
    <div className="mx-auto flex max-w-290 flex-col gap-6 px-4 pt-9 pb-16 sm:px-6">
      <h1 className="font-display text-4xl leading-tight font-medium sm:text-[44px]">Categorías</h1>
      {error ? (
        <ErrorMessage>No se pudieron cargar las categorías.</ErrorMessage>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-3">
          {genres.map((genre) => (
            <li key={genre.id}>
              <Link
                to={`/books?genre=${genre.slug}`}
                className="flex min-h-14 items-center rounded-md border border-line bg-white px-5 font-display text-lg font-medium text-ink no-underline"
              >
                {genre.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
