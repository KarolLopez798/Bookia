// Estado vacío (historia 1, escenario 6): mensaje y una acción opcional
import { MagnifyingGlassMinusIcon } from '@phosphor-icons/react';

export function EmptyState({ title, description, action }) {
  return (
    <section className="flex flex-col items-center gap-3 rounded-3xl border border-line bg-white px-6 py-10 text-center">
      <MagnifyingGlassMinusIcon
        weight="duotone"
        size={56}
        className="text-navy"
        aria-hidden="true"
      />
      <h2 className="font-display text-2xl font-semibold">{title}</h2>
      {description && <p className="text-muted">{description}</p>}
      {action}
    </section>
  );
}
