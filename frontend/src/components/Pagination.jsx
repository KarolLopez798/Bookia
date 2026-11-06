// Paginación: se oculta cuando solo hay una página (decisión del incremento 2)
const BUTTON = 'btn btn-secondary disabled:border-out-line disabled:text-muted';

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
