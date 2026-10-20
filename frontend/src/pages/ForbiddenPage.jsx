// Página "sin permiso": hay sesión, pero el rol no es admin (contracts/ui-routes.md)
import { LockIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';

export function ForbiddenPage() {
  return (
    <section className="mx-auto flex max-w-xl flex-col items-center gap-2.5 px-4 py-16 text-center">
      <LockIcon weight="duotone" size={56} className="text-navy" aria-hidden="true" />
      <h1 className="font-display text-2xl font-semibold">
        No tienes permiso para ver esta página
      </h1>
      <p className="text-muted">Esta sección es solo para administradores.</p>
      <Link
        to="/"
        className="mt-2 inline-flex min-h-11.5 items-center rounded-full border-2 border-navy px-5.5 font-bold text-navy no-underline hover:bg-navy/5 hover:text-navy"
      >
        Volver al catálogo
      </Link>
    </section>
  );
}
