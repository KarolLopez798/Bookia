// Tarjeta de una reserva (FR-033): libro, librería, dirección, precio, estado, fechas y motivo.
// Las acciones posibles llegan como children; showReader añade el nombre del lector (librería)
import { MapPinIcon, StorefrontIcon } from '@phosphor-icons/react';
import { Link } from 'react-router';
import { formatDateTime } from '../utils/formatDate.js';
import { formatPrice } from '../utils/formatPrice.js';
import { closeReasonLabel } from '../utils/reservationStatusLabel.js';
import { MapLinks } from './MapLinks.jsx';
import { StatusBadge } from './StatusBadge.jsx';

function datesOf(reservation) {
  const { status } = reservation;
  return [
    ['Solicitud', reservation.created_at],
    reservation.accepted_at && ['Aceptación', reservation.accepted_at],
    status === 'accepted' && ['Recoger antes del', reservation.pickup_deadline],
    status === 'pending' && ['Vence sin respuesta', reservation.expires_at],
    status !== 'accepted' &&
      reservation.pickup_deadline && ['Fecha límite de recogida', reservation.pickup_deadline],
    reservation.closed_at && ['Cierre', reservation.closed_at],
  ].filter((entry) => entry && entry[1]);
}

function closeText({ close_reason: reason, close_note: note }) {
  if (!reason || reason === 'picked_up') return '';
  return note ? `${closeReasonLabel(reason)}. Motivo: ${note}` : closeReasonLabel(reason);
}

export function ReservationCard({ reservation, currency, showReader = false, children }) {
  const reason = closeText(reservation);
  return (
    <li className="flex flex-col gap-2.5 rounded-md border border-line bg-white p-5.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h2 className="font-display text-[22px] leading-tight font-medium">
          <Link to={`/books/${reservation.book.id}`} className="text-ink hover:text-navy-hover">
            {reservation.book.title}
          </Link>
        </h2>
        <StatusBadge status={reservation.status} />
      </div>
      {showReader && (
        <p className="text-[15px] font-semibold">
          Lector: {reservation.reader?.name ?? 'cuenta eliminada'}
        </p>
      )}
      <p className="flex items-start gap-1.5 text-[15px]">
        <StorefrontIcon
          weight="duotone"
          size={18}
          className="mt-0.5 flex-none"
          aria-hidden="true"
        />
        <strong>{reservation.store.name}</strong>
      </p>
      <p className="flex items-start gap-1.5 text-[15px] text-muted">
        <MapPinIcon weight="duotone" size={18} className="mt-0.5 flex-none" aria-hidden="true" />
        <span>{reservation.store.address}</span>
      </p>
      {/* La librería no necesita llegar a su propio local */}
      {!showReader && (
        <MapLinks address={reservation.store.address} storeName={reservation.store.name} />
      )}
      <p className="text-lg font-bold">{formatPrice(reservation.price_cents, currency)}</p>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-[15px]">
        {datesOf(reservation).map(([term, value]) => (
          <div key={term} className="contents">
            <dt className="text-muted">{term}</dt>
            <dd className="font-semibold">{formatDateTime(value)}</dd>
          </div>
        ))}
      </dl>
      {reason && <p className="text-[15px]">{reason}</p>}
      {children && <div className="mt-1 flex flex-wrap gap-2">{children}</div>}
    </li>
  );
}
