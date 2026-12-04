// Enlaces a Google Maps a partir de una dirección escrita, sin clave ni cuenta (V3, research V3-R9)
const REGION = 'Huauchinango, Puebla, México';
// La dirección ya dice su ciudad: la menciona, o sigue al código postal («73080 Xicotepec»)
const HAS_CITY = /huauchinango|xicotepec|\b\d{5},? (?!pue)[a-z]/i;
const withoutAccents = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** Dirección completada con la ciudad y el estado si no menciona ninguna ciudad. */
export function fullAddress(address) {
  const text = address.trim().replace(/[,.\s]+$/, '');
  return HAS_CITY.test(withoutAccents(text)) ? text : `${text}, ${REGION}`;
}

const mapsUrl = (path, param, address) =>
  `https://www.google.com/maps/${path}/?api=1&${param}=${encodeURIComponent(fullAddress(address))}`;

export const mapSearchUrl = (address) => mapsUrl('search', 'query', address);
export const directionsUrl = (address) => mapsUrl('dir', 'destination', address);
