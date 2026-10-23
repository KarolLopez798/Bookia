// Estado de una reserva: el texto lo dice siempre, el color solo lo refuerza (WCAG 1.4.1)
import { reservationStatusLabel } from '../utils/reservationStatusLabel.js';

const TONES = {
  pending: 'bg-genre-amber-bg text-genre-amber-fg',
  accepted: 'bg-ok-bg text-ok-fg',
  picked_up: 'bg-genre-sky-bg text-genre-sky-fg',
  rejected: 'bg-danger-bg text-danger-fg',
  cancelled: 'border border-out-line bg-out-bg text-out-fg',
  expired: 'border border-out-line bg-out-bg text-out-fg',
};

export function StatusBadge({ status }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-sm font-bold whitespace-nowrap ${TONES[status] ?? TONES.expired}`}
    >
      {reservationStatusLabel(status)}
    </span>
  );
}
