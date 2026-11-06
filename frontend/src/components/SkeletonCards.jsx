// Esqueletos de carga del catálogo (decisión de diseño aprobada en lugar de un spinner), con la forma
// y la rejilla de BookCard para que la página no salte al cargar
import { BOOK_GRID } from './BookCard.jsx';

export function SkeletonCards({ count = 6, label = 'Cargando libros…' }) {
  return (
    <div>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div aria-hidden="true" className={BOOK_GRID}>
        {Array.from({ length: count }, (_, index) => (
          <div
            key={index}
            className="flex flex-col gap-2 rounded-md border border-line bg-white p-2.5 sm:gap-3 sm:p-3.5"
          >
            <div className="aspect-[2/3] motion-safe:animate-pulse rounded-xs bg-skeleton" />
            <div className="h-3 w-1/3 motion-safe:animate-pulse rounded-md bg-skeleton-soft" />
            <div className="h-5 w-3/4 motion-safe:animate-pulse rounded-md bg-skeleton" />
            <div className="h-3.5 w-1/2 motion-safe:animate-pulse rounded-md bg-skeleton-soft" />
            <div className="min-h-10 motion-safe:animate-pulse rounded-lg bg-skeleton sm:min-h-12" />
          </div>
        ))}
      </div>
    </div>
  );
}
