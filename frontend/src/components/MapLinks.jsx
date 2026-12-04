// Enlaces a Google Maps junto a la dirección de una librería (V3, FR-030 a FR-032). Se abren en otra
// pestaña y no envían a Google nada más que la dirección
import { ArrowSquareOutIcon, MapTrifoldIcon, SignpostIcon } from '@phosphor-icons/react';
import { directionsUrl, mapSearchUrl } from '../utils/mapsLinks.js';

function MapLink({ href, icon: Icon, label, storeName }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-6 items-center gap-1.5 text-sm font-bold"
    >
      <Icon weight="duotone" size={18} className="flex-none" aria-hidden="true" />
      {label}
      <span className="sr-only">{storeName ? `: ${storeName}` : ''} (se abre en otra pestaña)</span>
    </a>
  );
}

/** «Ver en Google Maps» y «Cómo llegar» de una librería. */
export function MapLinks({ address, storeName }) {
  if (!address?.trim()) return null;
  return (
    <span className="flex flex-wrap gap-x-4 gap-y-1">
      <MapLink
        href={mapSearchUrl(address)}
        icon={MapTrifoldIcon}
        label="Ver en Google Maps"
        storeName={storeName}
      />
      <MapLink
        href={directionsUrl(address)}
        icon={SignpostIcon}
        label="Cómo llegar"
        storeName={storeName}
      />
    </span>
  );
}

/** Comprobar en Google Maps la dirección que se está escribiendo, antes de enviarla (FR-032). */
export function CheckAddressLink({ address }) {
  if (address.trim().length < 5) return null;
  return (
    <MapLink
      href={mapSearchUrl(address)}
      icon={ArrowSquareOutIcon}
      label="Comprobar en Google Maps"
    />
  );
}
