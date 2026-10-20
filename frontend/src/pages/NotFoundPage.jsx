// Página "no encontrado" (casos límite: URL de un libro o establecimiento eliminado)
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-2.5 px-4 py-16 text-center">
      <p className="font-display text-[64px] leading-none font-semibold text-navy">404</p>
      <h1 className="font-display text-2xl font-semibold">No encontramos esta página</h1>
      <p className="text-muted">Puede que el libro o el establecimiento se haya eliminado.</p>
      <Link
        to="/"
        className="mt-2 inline-flex min-h-11.5 items-center rounded-full bg-accent px-5.5 font-bold text-white no-underline hover:bg-accent-dark hover:text-white"
      >
        Volver al catálogo
      </Link>
    </section>
  );
}
