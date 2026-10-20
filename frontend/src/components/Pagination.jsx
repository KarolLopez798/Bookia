// Paginación: se oculta cuando solo hay una página (decisión del incremento 2)
const BUTTON =
  'min-h-11 rounded-full border-2 px-4 font-bold border-navy text-navy hover:bg-navy/5 disabled:border-out-line disabled:text-muted disabled:hover:bg-transparent';

export function Pagination({ page, totalPages, onChange }) {
  if (!totalPages || totalPages <= 1) return null;
  return (
    <nav aria-label="Paginación" className="flex items-center justify-center gap-3 font-semibold">
      <button
        type="button"
        className={BUTTON}
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
      >
        ← Anterior
      </button>
      <span>
        Página {page} de {totalPages}
      </span>
      <button
        type="button"
        className={BUTTON}
        disabled={page >= totalPages}
        onClick={() => onChange(page + 1)}
      >
        Siguiente →
      </button>
    </nav>
  );
}
