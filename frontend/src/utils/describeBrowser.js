// Nombre corto de un navegador a partir de su user agent: «Chrome en Windows». El orden importa,
// porque Edge y Opera también dicen Chrome, y Chrome también dice Safari
const BROWSERS = [
  [/Edg/, 'Edge'],
  [/OPR/, 'Opera'],
  [/Firefox/, 'Firefox'],
  [/Chrome|CriOS/, 'Chrome'],
  [/Safari/, 'Safari'],
];
const SYSTEMS = [
  [/iPhone|iPad/, 'iOS'],
  [/Android/, 'Android'],
  [/Windows/, 'Windows'],
  [/Mac OS/, 'macOS'],
  [/Linux/, 'Linux'],
];
const match = (list, userAgent) => list.find(([pattern]) => pattern.test(userAgent))?.[1];

export function describeBrowser(userAgent) {
  const browser = match(BROWSERS, userAgent ?? '') ?? 'Navegador';
  const system = match(SYSTEMS, userAgent ?? '');
  return system ? `${browser} en ${system}` : browser;
}
