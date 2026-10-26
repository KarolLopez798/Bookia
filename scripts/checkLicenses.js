// Comprobación de licencias (T099; T006 de V1 y constitución 1.0.1 § Licencias).
// - Directas (dependencies y devDependencies de la raíz, backend y frontend): MIT o Apache-2.0,
//   salvo dotenv (BSD-2-Clause), la excepción expresa de la constitución.
// - Transitivas (todo el árbol de `npm ls --all`): MIT, Apache-2.0, ISC, BSD-2-Clause,
//   BSD-3-Clause o 0BSD.
// Imprime la tabla de directas y las transitivas que no cumplen, con quién las trae, y termina
// con código 1 si hay alguna infracción. Uso: npm run licenses
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WORKSPACES = ['.', 'backend', 'frontend'];
const DIRECT_ALLOWED = new Set(['MIT', 'Apache-2.0']);
const DIRECT_EXCEPTIONS = { dotenv: 'BSD-2-Clause' };
const TRANSITIVE_ALLOWED = new Set([
  'MIT',
  'Apache-2.0',
  'ISC',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
]);

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** Licencia declarada en el package.json: `license` (texto u objeto) o el antiguo `licenses`. */
function licenseOf(pkg) {
  if (typeof pkg.license === 'string') return pkg.license;
  if (pkg.license?.type) return pkg.license.type;
  if (Array.isArray(pkg.licenses)) {
    return pkg.licenses.map((entry) => entry.type ?? entry).join(' OR ');
  }
  return null;
}

/**
 * ¿Cumple una expresión SPDX? Con OR basta una alternativa permitida; con AND, todas.
 * Ejemplos: "MIT", "(MIT OR Apache-2.0)", "MIT AND ISC".
 */
export function satisfies(expression, allowed) {
  if (!expression) return false;
  const clean = expression.replace(/[()]/g, ' ').trim();
  return clean
    .split(/\s+OR\s+/i)
    .some((option) => option.split(/\s+AND\s+/i).every((id) => allowed.has(id.trim())));
}

/** Busca el package.json instalado de una dependencia desde un workspace (sin hoisting o con él). */
function installedPackage(name, workspace) {
  for (const base of [path.join(ROOT, workspace), ROOT]) {
    const file = path.join(base, 'node_modules', name, 'package.json');
    if (existsSync(file)) return readJson(file);
  }
  return null;
}

function checkDirect() {
  const rows = [];
  for (const workspace of WORKSPACES) {
    const manifest = readJson(path.join(ROOT, workspace, 'package.json'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    for (const name of Object.keys(deps).sort()) {
      const pkg = installedPackage(name, workspace);
      const license = pkg ? licenseOf(pkg) : null;
      const exception = DIRECT_EXCEPTIONS[name] === license;
      const ok = exception || satisfies(license, DIRECT_ALLOWED);
      rows.push({
        workspace: workspace === '.' ? 'raíz' : workspace,
        name,
        license: license ?? (pkg ? 'sin licencia' : 'no instalada'),
        ok,
        note: exception ? 'excepción de la constitución' : '',
      });
    }
  }
  return rows;
}

/** Recorre el árbol de npm ls y devuelve las transitivas que no cumplen, con su cadena. */
function checkTransitive(directNames) {
  // Con `npm run licenses`, npm_execpath apunta a su CLI: se lanza con este mismo Node, sin shell
  const npmCli = process.env.npm_execpath;
  const lsArgs = ['ls', '--all', '--json', '--long'];
  const output = execFileSync(
    npmCli ? process.execPath : 'npm',
    npmCli ? [npmCli, ...lsArgs] : lsArgs,
    {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      shell: !npmCli && process.platform === 'win32',
      // npm ls sale con 1 si hay dependencias opcionales sin instalar; el JSON sigue siendo válido
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  const tree = JSON.parse(output);
  const failures = new Map();
  const seen = new Set();
  const walk = (node, chain) => {
    for (const [name, child] of Object.entries(node.dependencies ?? {})) {
      const via = [...chain, name];
      // Opcionales o peer sin instalar (binarios de otras plataformas, extras de mongodb o de
      // vite): no forman parte de lo que se instala ni se ejecuta
      const file = child.path && path.join(child.path, 'package.json');
      // Los workspaces (@bookia/*) no tienen versión en npm ls, pero hay que recorrerlos
      const workspace = name.startsWith('@bookia/');
      if (!workspace && (!child.version || child.missing || !file || !existsSync(file))) continue;
      const id = `${name}@${child.version}`;
      // Los workspaces no son paquetes de terceros: solo se recorren
      if (!workspace && !directNames.has(name) && !seen.has(id)) {
        seen.add(id);
        const license = child.license ?? licenseOf(readJson(file));
        if (!satisfies(license, TRANSITIVE_ALLOWED)) {
          const entry = failures.get(id) ?? { id, license: license ?? 'sin licencia', via: [] };
          entry.via.push(via.join(' > '));
          failures.set(id, entry);
        }
      }
      walk(child, via);
    }
  };
  walk(tree, []);
  return {
    checked: seen.size,
    failures: [...failures.values()].sort((a, b) => a.id.localeCompare(b.id)),
  };
}

function main() {
  const direct = checkDirect();
  console.info('Dependencias directas (MIT o Apache-2.0; dotenv, BSD-2-Clause, por excepción):');
  for (const { workspace, name, license, ok, note } of direct) {
    const status = ok ? 'cumple' : 'NO CUMPLE';
    console.info(
      `  ${workspace.padEnd(8)} ${name.padEnd(34)} ${license.padEnd(13)} ${status} ${note}`,
    );
  }
  const { checked, failures } = checkTransitive(new Set(direct.map(({ name }) => name)));
  console.info(`Transitivas revisadas: ${checked}.`);
  if (failures.length === 0) {
    console.info('Todas las transitivas tienen una licencia permitida.');
  } else {
    console.info(`Transitivas con una licencia fuera de la lista (${failures.length}):`);
    for (const { id, license, via } of failures) {
      console.info(`- ${id}: ${license}`);
      for (const chain of via.slice(0, 3)) console.info(`    la trae: ${chain}`);
    }
  }
  const directFailures = direct.filter((row) => !row.ok).length;
  if (directFailures > 0 || failures.length > 0) {
    console.error(
      `Licencias: ${directFailures} directas y ${failures.length} transitivas no cumplen la constitución.`,
    );
    process.exitCode = 1;
  } else {
    console.info('Licencias: todo cumple la constitución.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
