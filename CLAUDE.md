# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Idioma

- Responde en español. Documentos, comentarios, mensajes de commit y todo texto visible para el usuario en español.
- Identificadores, nombres de comandos, flags y valores técnicos en inglés.

## Estado del proyecto

- **Bookia V2** (`specs/002-bookia-v2/`) está completa: las ocho historias (M1 a M6), la fase 7b de ajustes y el cierre de M7. El estado tarea a tarea está en `specs/002-bookia-v2/tasks.md` y la validación, con las propuestas de accesibilidad pendientes de decisión, en `checklists/validation.md`. La feature `001-book-catalog-stores` (MVP de V1) queda como histórico.
- **Bookia V3** (`specs/003-bookia-v3/`) está implementada: N1 a N3 y N5 a N10 (N4, el inicio de sesión con Google, se retiró). Lo que depende del usuario está en `specs/003-bookia-v3/checklists/validation.md`. Sus contratos y su modelo de datos describen solo los cambios sobre V2.
- Repositorio git en este directorio, subido a GitHub (`KarolLopez798/Bookia`, privado). Desde el 2026-10-26 `main` contiene la V2 (avance rápido desde `002-bookia-v2`, que se conserva). El CI de GitHub Actions (`.github/workflows/ci.yml`) ejecuta lint, pruebas, licencias y build en cada push y pull request. `backend/.env` contiene credenciales: nunca se versiona.
- La base real de Atlas (`bookia`) está migrada a V3 desde el 2026-12-04; el respaldo previo, con los datos de V2, está en `bookia_respaldo_v3` (ver `specs/003-bookia-v3/checklists/validation.md` § 5). Ninguna escritura en Atlas sin autorización expresa del usuario. Ojo: `npm run dev` conecta con Atlas y crea los índices que falten; para probar, usa `npm run dev:memory`.
- Las pruebas del backend se lanzan desde `bookia/` (`npm test -w backend -- <archivos>`): `mongodb-memory-server` busca su binario según `INIT_CWD`, y lanzarlas desde `backend/` descarga otro. Una ejecución parcial sale con código 1 por los umbrales de cobertura globales: mira el número de pruebas.
- Este directorio (`bookia/`) es la raíz del proyecto Spec Kit: ejecuta aquí los scripts y crea aquí el código. Desde el directorio padre, `Get-RepoRoot` resuelve una ruta equivocada.

## Fuentes de verdad (por orden de prioridad)

1. `.specify/memory/constitution.md`: prevalece sobre cualquier otra guía. Se deriva de `../reglas.md`. Versión 1.0.2.
2. `specs/NNN-nombre/spec.md` de cada feature (se deriva de `../spec-input.md`) y sus contratos en `contracts/`.
3. `plan.md`, `data-model.md` y `research.md` de la feature, con las decisiones técnicas concretas.

Lee estos archivos en lugar de fiarte de resúmenes, incluido este.

## Seguridad de los datos (V3)

- `backend/src/security/ownerPolicy.js` limita cada operación de Mongoose a los datos de quien hace la petición. Todo modelo nuevo con dueño declara su regla con `schema.plugin(ownerPolicy, …)`; una prueba falla si falta.
- Una operación que necesite datos de varios dueños se envuelve en `runAsSystem('motivo', fn)` y se añade a la lista aprobada de `tests/unit/security/requestContext.test.js`. Úsalo solo en lo imprescindible.
- No uses `Model.collection` fuera de `scripts/` (ESLint lo prohíbe) ni `$lookup` sobre colecciones con dueño: las dos cosas se saltan la regla.

## Publicación (V3-R14)

- En Vercel: `vercel.json` y `api/index.js` (→ `backend/src/serverless.js`). No hay trabajos periódicos ni memoria compartida entre peticiones: lo que deba ocurrir tras responder va en `runInBackground`, y lo periódico, en `controllers/cronController.js` además de en `jobs/`.
- Si cambian las cabeceras de seguridad, cambia también `vercel.json` (lo comprueba `serverless.test.js`).

## Flujo Spec Kit

- Integración `claude` con scripts PowerShell (`.specify/scripts/powershell/*.ps1`). Las skills están en `.claude/skills/speckit-*`; las plantillas, en `.specify/templates/`.
- Ciclo: `speckit-constitution` → `speckit-specify` → `speckit-plan` → `speckit-tasks` → `speckit-implement`, con revisión tras la spec y tras el plan. Hay skills auxiliares (`speckit-clarify`, `speckit-analyze`, `speckit-checklist`, `speckit-converge`).
- Las features nuevas se numeran de forma secuencial (`specs/NNN-nombre/`).
- `.specify/feature.json` es estado local que gestiona Spec Kit; no lo edites a mano.

## Comandos y arquitectura

Definidos en `specs/002-bookia-v2/plan.md` (y, para la base, en `specs/001-book-catalog-stores/plan.md`). Detalles de uso en `README.md`.

- Monorepo con workspaces de npm: `backend/` (Express 5 + Mongoose 8, ESM) y `frontend/` (React 19 + Vite 8 + React Router 7 en modo *data* + Tailwind 4 + iconos Phosphor *duotone*).
- Comandos desde `bookia/`: `npm install`, `npm run db:check`, `npm run seed`, `npm run seed:demo`, `npm run dev` (API en :3000 y SPA en :5173), `npm run dev:api`, `npm run dev:web`, `npm run dev:memory` (base en memoria con datos de demostración, sin Atlas), `npm run migrate:v2` y `npm run migrate:v3` (simulan; `-- --apply` escribe), `npm run demo:purge` y `npm run stores:rename` (datos de demostración; simulan), `npm run covers:fill` (portadas de Open Library; simula, `-- --apply` escribe), `npm run build`, `npm run lint`, `npm test` y `npm run licenses`.
- MongoDB tiene que ser un *replica set* (las reservas y la auditoría usan transacciones); las pruebas usan `MongoMemoryReplSet`.
- La API usa campos JSON en `snake_case` y rutas en `camelCase`. El contrato está en `specs/002-bookia-v2/contracts/`, con los cambios de V3 en `specs/003-bookia-v3/contracts/`.
