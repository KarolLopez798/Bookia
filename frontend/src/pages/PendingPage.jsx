// PROVISIONAL (aprobado para el incremento 1): ocupa las rutas cuyas pantallas llegan en
// incrementos posteriores. Se elimina cuando se implementan todas.
export function PendingPage({ title, increment }) {
  return (
    <section className="mx-auto flex max-w-290 flex-col gap-1 px-4 py-9 sm:px-6">
      <h1 className="font-display text-[44px] leading-tight font-semibold">{title}</h1>
      <p className="text-muted">En construcción (incremento {increment})</p>
    </section>
  );
}
