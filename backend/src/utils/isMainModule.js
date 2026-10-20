// Indica si el módulo se ejecuta directamente con `node archivo.js` (y no se importa)
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function isMainModule(importMetaUrl) {
  if (!process.argv[1]) return false;
  return path.resolve(fileURLToPath(importMetaUrl)) === path.resolve(process.argv[1]);
}
