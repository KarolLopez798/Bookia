// Disponibilidad en un establecimiento: texto, no solo color
export function AvailabilityBadge({ available }) {
  if (available <= 0) {
    return (
      <span className="rounded-full bg-out-bg px-3 py-1 text-sm font-bold whitespace-nowrap text-out-fg">
        Agotado
      </span>
    );
  }
  return (
    <span className="rounded-full bg-ok-bg px-3 py-1 text-sm font-bold whitespace-nowrap text-ok-fg">
      {available} {available === 1 ? 'disponible' : 'disponibles'}
    </span>
  );
}
