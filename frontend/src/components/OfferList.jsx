// Ofertas de las librerías activas en la ficha del libro (FR-012): dirección, horario, precio,
// unidades y ficha local. Si ninguna tiene ejemplares, lo dice expresamente
import { ClockIcon, MapPinIcon, PhoneIcon, StorefrontIcon } from '@phosphor-icons/react';
import { formatPrice } from '../utils/formatPrice.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';
import { MapLinks } from './MapLinks.jsx';
import { ReserveButton } from './ReserveButton.jsx';

const CONDITION_LABELS = { new: 'Nuevo', used: 'Usado' };

function InfoLine({ icon: Icon, children }) {
  return (
    <span className="flex items-start gap-1.5 text-sm text-muted">
      <Icon weight="duotone" size={18} className="mt-0.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export function NoStockNotice() {
  return (
    <p className="flex items-start gap-3 rounded-md border border-out-line bg-out-bg px-4.5 py-4 text-out-fg">
      <StorefrontIcon weight="duotone" size={22} className="mt-0.5 flex-none" aria-hidden="true" />
      Actualmente no hay existencias en ninguna librería.
    </p>
  );
}

/** Con `book` ({id, title}), cada oferta ofrece reservar (M4, FR-012). */
export function OfferList({ offers, currency, book }) {
  const anyAvailable = offers.some((offer) => offer.available > 0);
  return (
    <div className="flex flex-col gap-3">
      {!anyAvailable && <NoStockNotice />}
      {offers.length > 0 && (
        <ul className="flex flex-col gap-3">
          {offers.map((offer) => (
            <li
              key={offer.store_id}
              className="flex flex-wrap justify-between gap-3 rounded-md border border-line bg-white px-5 py-4.5"
            >
              <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
                <h3 className="text-[17px] font-bold">{offer.store_name}</h3>
                <InfoLine icon={MapPinIcon}>{offer.address}</InfoLine>
                <MapLinks address={offer.address} storeName={offer.store_name} />
                <InfoLine icon={ClockIcon}>{offer.opening_hours}</InfoLine>
                {offer.phone && <InfoLine icon={PhoneIcon}>{offer.phone}</InfoLine>}
                <span className="text-sm">
                  {CONDITION_LABELS[offer.item_condition] ?? offer.item_condition}
                  {offer.edition_notes && ` · ${offer.edition_notes}`}
                </span>
                {offer.local_description && (
                  <p className="text-sm text-muted">{offer.local_description}</p>
                )}
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <span className="text-lg font-bold">
                  {formatPrice(offer.price_cents, currency)}
                </span>
                <AvailabilityBadge available={offer.available} />
                {book && <ReserveButton book={book} offer={offer} currency={currency} />}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
