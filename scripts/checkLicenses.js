// Comprobación de licencias (T099; T006 de V1 y constitución 1.0.2 § Licencias).
// - Directas (dependencies y devDependencies de la raíz, backend y frontend): MIT o Apache-2.0,
//   salvo dotenv (BSD-2-Clause), la excepción expresa de la constitución.
// - Transitivas (todo el árbol de `npm ls --all`): MIT, Apache-2.0, ISC, BSD-2-Clause,
//   BSD-3-Clause, 0BSD, MIT-0, CC0-1.0 o BlueOak-1.0.0. CC-BY-4.0 solo en paquetes de datos y
//   MPL-2.0 solo en herramientas de compilación de la pila obligatoria, y ninguna de las dos en
//   el árbol de producción (`npm ls --omit=dev`).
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
  'MIT-0',
  'CC0-1.0',
  'BlueOak-1.0.0',
]);
// Licencias que solo se admiten en paquetes concretos y nunca en producción (constitución 1.0.2)
const CONDITIONAL = {
  'CC-BY-4.0': {
    reason: 'paquete de datos',
    allows: (name) => name === 'caniuse-lite',
  },
  'MPL-2.0': {
    reason: 'herramienta de compilación de Vite y Tailwind CSS',
    allows: (name) => name === 'lightningcss' || name.startsWith('lightningcss-'),
  },
};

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
      rows.push({
        workspace: workspace === '.' ? 'raíz' : workspace,
        name,
        license: license ?? (pkg ? 'sin licencia' : 'no instalada'),
        ok: exception || satisfies(license, DIRECT_ALLOWED),
        note: exception ? 'excepción de la constitución' : '',
      });
    }
  }
  return rows;
}

/** Árbol de `npm ls` en JSON. Con `npm run licenses`, npm_execpath apunta a su CLI. */
function npmLs(extraArgs = []) {
  const npmCli = process.env.npm_execpath;
  const args = ['ls', '--all', '--json', '--long', ...extraArgs];
  const output = execFileSync(
    npmCli ? process.execPath : 'npm',
    npmCli ? [npmCli, ...args] : args,
    {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
      shell: !npmCli && process.platform === 'win32',
      // npm ls sale con 1 si hay dependencias opcionales sin instalar; el JSON sigue siendo válido
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  return JSON.parse(output);
}

/**
 * Paquetes instalados del árbol, una vez por nombre y versión, con su licencia y las cadenas por
 * las que llegan. Se saltan las opcionales o peer sin instalar (binarios de otras plataformas,
 * extras de mongodb o de vite) y los workspaces (@bookia/*), que solo se recorren.
 */
function installedPackages(tree) {
  const packages = new Map();
  const walk = (node, chain) => {
    for (const [name, child] of Object.entries(node.dependencies ?? {})) {
      const via = [...chain, name];
      const workspace = name.startsWith('@bookia/');
      const file = child.path && path.join(child.path, 'package.json');
      if (!workspace && (!child.version || child.missing || !file || !existsSync(file))) continue;
      if (!workspace) {
        const id = `${name}@${child.version}`;
        const known = packages.get(id);
        if (known) known.via.push(via.join(' > '));
        else {
          const license = child.license ?? licenseOf(readJson(file));
          packages.set(id, { id, name, license, via: [via.join(' > ')] });
        }
      }
      // Siempre se recorre: la primera aparición puede ser un nodo «deduped» sin hijos
      walk(child, via);
    }
  };
  walk(tree, []);
  return packages;
}

function checkTransitive(directNames) {
  const all = installedPackages(npmLs());
  const production = new Set(installedPackages(npmLs(['--omit=dev'])).keys());
  const failures = [];
  const conditional = [];
  let checked = 0;
  for (const entry of [...all.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    if (directNames.has(entry.name)) continue;
    checked += 1;
    if (satisfies(entry.license, TRANSITIVE_ALLOWED)) continue;
    const rule = CONDITIONAL[entry.license];
    const inProduction = production.has(entry.id);
    if (rule?.allows(entry.name) && !inProduction) {
      conditional.push({ ...entry, reason: rule.reason });
      continue;
    }
    let why = 'licencia no permitida';
    if (rule) why = inProduction ? 'llega a producción' : `solo se admite en: ${rule.reason}`;
    failures.push({ ...entry, license: entry.license ?? 'sin licencia', why });
  }
  return { checked, failures, conditional };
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
  const { checked, failures, conditional } = checkTransitive(
    new Set(direct.map(({ name }) => name)),
  );
  console.info(`Transitivas revisadas: ${checked}.`);
  if (conditional.length > 0) {
    console.info('Admitidas por la regla condicional (fuera de producción):');
    for (const { id, license, reason } of conditional) {
      console.info(`  ${id}: ${license} (${reason})`);
    }
  }
  if (failures.length === 0) {
    console.info('Todas las transitivas tienen una licencia permitida.');
  } else {
    console.info(`Transitivas que no cumplen (${failures.length}):`);
    for (const { id, license, why, via } of failures) {
      console.info(`- ${id}: ${license} (${why})`);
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
    console.info('Licencias: todo cumple la constitución 1.0.2.');
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
