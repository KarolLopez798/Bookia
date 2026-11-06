// Página "no encontrado" (casos límite: URL de un libro o establecimiento eliminado)
import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-2.5 px-4 py-16 text-center">
      <p className="font-display text-[64px] leading-none font-medium text-navy">404</p>
      <h1 className="font-display text-2xl font-medium">No encontramos esta página</h1>
      <p className="text-muted">Puede que el libro o el establecimiento se haya eliminado.</p>
      <Link to="/" className="btn btn-primary mt-2">
        Volver al catálogo
      </Link>
    </section>
  );
}
