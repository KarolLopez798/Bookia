// Esqueletos de carga del catálogo (decisión de diseño aprobada en lugar de un spinner)
export function SkeletonCards({ count = 6, label = 'Cargando libros…' }) {
  return (
    <div>
      <p role="status" className="sr-only">
        {label}
      </p>
      <div
        aria-hidden="true"
        className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-5"
      >
        {Array.from({ length: count }, (_, index) => (
          <div key={index} className="overflow-hidden rounded-[20px] border border-line bg-white">
            <div className="h-10 animate-pulse bg-skeleton" />
            <div className="flex flex-col gap-2.5 px-5 py-4">
              <div className="h-5 w-3/4 animate-pulse rounded-md bg-skeleton" />
              <div className="h-3.5 w-1/2 animate-pulse rounded-md bg-skeleton-soft" />
              <div className="h-4.5 w-1/4 animate-pulse rounded-md bg-skeleton" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
