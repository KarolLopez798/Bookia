// Establecimientos donde está un libro: dirección, horario, teléfono, precio y unidades
import { ClockIcon, MapPinIcon, PhoneIcon } from '@phosphor-icons/react';
import { formatPrice } from '../utils/formatPrice.js';
import { AvailabilityBadge } from './AvailabilityBadge.jsx';

function InfoLine({ icon: Icon, children }) {
  return (
    <span className="flex items-start gap-1.5 text-sm text-muted">
      <Icon weight="duotone" size={18} className="mt-0.5 flex-none" aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export function StoreAvailabilityList({ stores, currency }) {
  if (stores.length === 0) {
    return (
      <p className="flex items-start gap-3 rounded-[18px] border border-out-line bg-out-bg px-4.5 py-4 text-out-fg">
        <MapPinIcon weight="duotone" size={22} className="mt-0.5 flex-none" aria-hidden="true" />
        Este libro no está disponible en ningún establecimiento.
      </p>
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {stores.map((store) => (
        <li
          key={store.store_id}
          className="flex flex-wrap justify-between gap-3 rounded-[20px] border border-line bg-white px-5 py-4.5"
        >
          <div className="flex min-w-0 flex-[1_1_240px] flex-col gap-1">
            <h3 className="text-[17px] font-bold">{store.name}</h3>
            <InfoLine icon={MapPinIcon}>{store.address}</InfoLine>
            <InfoLine icon={ClockIcon}>{store.opening_hours}</InfoLine>
            {store.phone && <InfoLine icon={PhoneIcon}>{store.phone}</InfoLine>}
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <span className="text-lg font-bold">{formatPrice(store.price_cents, currency)}</span>
            <AvailabilityBadge available={store.available} />
          </div>
        </li>
      ))}
    </ul>
  );
}
