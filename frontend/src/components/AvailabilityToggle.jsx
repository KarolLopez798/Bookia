// Filtro de disponibilidad (FR-011): sin marcar, los agotados también aparecen con su aviso
export function AvailabilityToggle({ checked, onChange }) {
  return (
    <label className="flex min-h-12 items-center gap-2.5 self-end font-bold">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="size-5 accent-accent"
      />
      Solo con existencias
    </label>
  );
}
