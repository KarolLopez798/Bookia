// Filtro por estado de los listados de reservas (FR-033): botones con aria-pressed
import { RESERVATION_FILTERS } from '../utils/reservationStatusLabel.js';

export function ReservationFilters({ status, onChange }) {
  return (
    <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
      {RESERVATION_FILTERS.map((filter) => (
        <button
          key={filter.value || 'all'}
          type="button"
          aria-pressed={status === filter.value}
          onClick={() => onChange(filter.value)}
          className={`min-h-10.5 rounded-full border-2 border-navy px-4.5 font-bold ${
            status === filter.value ? 'bg-navy text-white' : 'bg-white text-navy'
          }`}
        >
          {filter.label}
        </button>
      ))}
    </div>
  );
}
