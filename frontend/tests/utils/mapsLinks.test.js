// Enlaces a Google Maps (V3 T052; FR-030 y FR-031)
import { expect, it } from 'vitest';
import { directionsUrl, fullAddress, mapSearchUrl } from '../../src/utils/mapsLinks.js';

it('completa la dirección con la ciudad solo si falta', () => {
  expect(fullAddress(' Juárez 5, Centro. ')).toBe('Juárez 5, Centro, Huauchinango, Puebla, México');
  const complete = 'Juárez 5, Centro, 73160 HUAUCHINANGO, Pue';
  expect(fullAddress(complete)).toBe(complete);
});

it('no cambia de ciudad las librerías de otros municipios', () => {
  for (const address of [
    'Profesora Ofelia Galindo 110, Centro, 73080 Xicotepec de Juárez, Pue',
    'Juárez 5, Xicotepec',
    'Hidalgo 3, Centro, 73300 Chignahuapan, Pue',
  ]) {
    expect(fullAddress(address)).toBe(address);
  }
  expect(fullAddress('Juárez 5, 73160 Pue.')).toMatch(/Huauchinango, Puebla, México$/);
});

it('codifica acentos, «#», «&» y «s/n» sin alterar la dirección', () => {
  const address = 'Av. Juárez #12 & 5 de Mayo s/n, Huauchinango';
  for (const [url, path, param] of [
    [mapSearchUrl(address), '/maps/search/', 'query'],
    [directionsUrl(address), '/maps/dir/', 'destination'],
  ]) {
    const { origin, pathname, searchParams, hash } = new URL(url);
    expect([origin, pathname, hash]).toEqual(['https://www.google.com', path, '']);
    expect(Object.fromEntries(searchParams)).toEqual({ api: '1', [param]: address });
  }
});
