// Página "sin permiso": hay sesión, pero el rol no es admin (contracts/ui-routes.md)
import { LockIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';

export function ForbiddenPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-2.5 px-4 py-16 text-center">
      <LockIcon weight="duotone" size={56} className="text-navy" aria-hidden="true" />
      <h1 className="font-display text-2xl font-medium">No tienes permiso para ver esta página</h1>
      <p className="text-muted">Esta sección es solo para administradores.</p>
      <Link to="/" className="btn btn-secondary mt-2">
        Volver al catálogo
      </Link>
    </section>
  );
}
