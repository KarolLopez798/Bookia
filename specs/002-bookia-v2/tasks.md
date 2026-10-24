---

description: "Lista de tareas de la feature 002-bookia-v2"
---

# Tasks: Bookia V2: lectores, librerías, reservas, reseñas y moderación

**Input**: documentos de diseño de `specs/002-bookia-v2/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md), [contracts/ui-routes.md](./contracts/ui-routes.md) y [quickstart.md](./quickstart.md)

**Tests**: son obligatorios por el principio VI de la constitución: pruebas unitarias de los controladores con mocks, integración de los endpoints y al menos un 70 % de cobertura. En cada bloque, las pruebas se escriben primero y deben fallar antes de implementar.

**Organization**: las fases siguen los **módulos aprobados** (M1 a M7). Cada tarea lleva la historia de [spec.md](./spec.md) a la que sirve. Un módulo puede cubrir varias historias, o parte de una, porque el orden lo marcan las dependencias aprobadas en el plan general.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivos distintos y sin dependencias pendientes).
- **[Story]**: US1 a US8 de spec.md.

## Convenciones para todas las tareas

Son las de [V1](../001-book-catalog-stores/tasks.md#convenciones-para-todas-las-tareas), más estas:

- **Rutas**: relativas a `bookia/`.
- **Tamaño**: ningún archivo de más de 300 líneas.
- **Errores**: siempre con `HttpError`.
- **Escrituras con varios documentos**: van en `runInTransaction`, con la auditoría dentro de la misma transacción.
- **Estilos**: solo Tailwind.
- **Rutas de librería**: `authenticate`, `requireRole('store')`, `loadOwnStore` y, en las escrituras, `requireActiveStore`, en ese orden, antes de `validate` y del controlador. Nunca aceptan un `store_id` del cliente.
- **Resúmenes de `Book`**: toda operación que cambie ofertas, favoritos o reseñas llama al servicio que los recalcula (`refreshBookOffers`, `$inc` de `favorites_count` o `recomputeBookRating`) **dentro de la misma transacción**.
- **Protocolo de trabajo**: cada módulo empieza con su plan detallado aprobado; cada grupo de tareas se hace con autorización y termina con lint, pruebas y un commit en `002-bookia-v2`. Si una prueba falla por un motivo ajeno a la tarea, se para y se propone la corrección aparte.

---

## Phase 1: Setup

- [x] T001 Añade a `backend/src/config/env.js`, con validación zod y valor por defecto: `DEFAULT_PICKUP_DAYS` (3, mínimo 1, máximo 14), `MIN_TOP_RATED_USERS` (5, mínimo 1; la spec fija 5, y cambiarlo se sale de FR-046, así que hay que documentarlo en `.env.example`) y `NOTIFICATION_POLL_MS` (60000, mínimo 10000). Conserva `PENDING_TTL_DAYS` (7) y `EXPIRATION_INTERVAL_MS`, y deja `PICKUP_TTL_DAYS` como alias obsoleto de `DEFAULT_PICKUP_DAYS` (con un comentario). Documenta las variables en `backend/.env.example` sin valores reales.
- [x] T002 [P] Amplía `backend/tests/helpers/factories.js` con `createReader()`, `createStoreAccount({store})` (crea un usuario con `role: 'store'` y su `Store` con `owner_user_id`), `createOffer({store, book, stock, price})` y `loginAs` para cualquier rol.

---

## Phase 2: Foundational (parte de M1)

**⚠️ CRITICAL**: bloquea todos los módulos.

### Pruebas

- [x] T003 [P] Escribe `backend/tests/integration/authorization.test.js` (T128 de V1). Debe tener una tabla de **todas** las rutas de [contracts/rest-api.md](./contracts/rest-api.md) con su acceso (`público`, `lector`, `cuenta`, `librería` o `admin`) y comprobar `401` sin sesión y `403` con los roles no permitidos. Además, debe recorrer `app.router.stack` y comprobar que toda ruta con `authenticate` lleva `requireRole`. La tabla crece en cada módulo; las rutas que aún no existen se marcan `it.todo`.
- [x] T004 [P] Escribe `backend/tests/unit/middlewares.roles.test.js`: `requireRole('store')` deja pasar solo `store`; un token sin `ver` cuenta como `ver: 0`; un `ver` que no coincide con `token_version` da `401`.

### Implementación

- [x] T005 En `backend/src/models/User.js`: `ROLES = ['user', 'store', 'admin']`; añade `token_version` (Number, `default: 0`, `min: 0`, entero); añade `token_version` a los campos que elimina `toJSON`. `toUserMe` devuelve también `store: null`; M3 lo rellena.
- [x] T006 En `backend/src/utils/sessionCookie.js`: `signSessionToken(user)` incluye `{sub, ver: user.token_version ?? 0}`, y `verifySessionToken` devuelve `{sub, ver}` (si falta `ver`, 0). Actualiza las llamadas en `authController.js`.
- [x] T007 En `backend/src/middlewares/authenticate.js`: rechaza con `401 UNAUTHENTICATED` (y borra la cookie) si `ver !== user.token_version`.
- [x] T008 [P] En `backend/src/models/AuditLog.js`: amplía `AUDIT_ACTIONS` con `approve`, `reject`, `suspend`, `activate`, `assign_owner`, `hide`, `unhide`, `delete_permanent`, `dismiss` y `password_change`, y `AUDIT_ENTITY_TYPES` con `store_application`, `review` y `review_report`. En `backend/src/services/auditService.js`, elimina siempre `token_version` y, si `action === 'delete_permanent'`, también `comment`.
- [x] T009 [P] Crea `frontend/src/components/RequireAuth.jsx` (redirige a `/login?next=<ruta>`) y `frontend/src/components/RequireRole.jsx` (`roles` como prop; si no coincide, `ForbiddenPage`). Haz que `RequireAdmin.jsx` sea `RequireRole roles={['admin']}`.

**Checkpoint**: lint y pruebas en verde; las sesiones de V1 siguen funcionando.

---

## Phase 3: M1. Registro, sesión y perfil (US1, Priority: P1) 🎯

**Goal**: FR-001 a FR-008.

**Independent Test**: la historia 1 de spec.md.

### Pruebas

- [x] T010 [P] [US1] Escribe `backend/tests/integration/auth.register.test.js` (T079 de V1):
  - Registro válido → `201`, cookie y `role: 'user'`; el hash empieza por `$2` y tiene un coste ≥ 10.
  - Correo repetido con otras mayúsculas → `409 EMAIL_TAKEN`.
  - Contraseñas `abcdefgh`, `1234567` y `12345678` → `400` en el campo `password`.
  - Un cuerpo con `role: 'admin'` → `400` (esquema estricto).
- [x] T011 [P] [US1] Escribe `backend/tests/integration/auth.lockout.test.js` (T080 de V1): 5 fallos fijan `locked_until`; el 6.º intento con la contraseña correcta da el `401` genérico; tras poner `locked_until` en el pasado, entra y el contador vuelve a 0; 20 fallos simultáneos con `Promise.all` dejan la cuenta bloqueada.
- [x] T012 [P] [US1] Escribe `backend/tests/integration/profile.test.js`:
  - `PATCH /me` cambia el nombre.
  - `POST /me/password` con la contraseña actual errónea → `400 INVALID_PASSWORD` en `current_password`, y la sesión sigue válida.
  - Un cambio correcto → `204`, cookie nueva, la cookie antigua da `401`, se audita como `password_change` sin hash y la sesión nueva funciona.
  - No se puede cambiar otra cuenta: no hay ningún parámetro de id.
- [x] T013 [P] [US1] Escribe `backend/tests/unit/controllers/authController.test.js` (T081 de V1) y `backend/tests/unit/controllers/profileController.test.js`, con `User` y `bcrypt` mockeados.
- [x] T014 [P] [US1] Escribe `frontend/tests/pages/RegisterPage.test.jsx` (política de contraseña, `409` en el campo de correo y redirección), `frontend/tests/pages/ProfilePage.test.jsx` (cambio de nombre y de contraseña, con errores) y `frontend/tests/components/NavBar.test.jsx` (enlaces de cada rol según [ui-routes.md](./contracts/ui-routes.md#navegación-por-rol-navbar), menú móvil con `aria-expanded` y cierre con Esc).

### Implementación

- [x] T015 [US1] En `backend/src/validators/authValidators.js`, añade `registerSchema` como `z.strictObject`:
  - `name`: 1–100, recortado.
  - `email`: correo, recortado y en minúsculas.
  - `password`: «al menos 8 caracteres e incluir al menos una letra y un número», con el mensaje «La contraseña debe tener al menos 8 caracteres, con letras y números».

  Crea `backend/src/validators/profileValidators.js` con `updateProfileSchema {name}` y `changePasswordSchema {current_password, new_password}`; `new_password` sigue la misma política.
- [x] T016 [US1] En `backend/src/controllers/authController.js`:
  - Añade `register`: hash con `ENV.BCRYPT_ROUNDS`, `role: 'user'`, cookie y `201 UserMe`.
  - En `login`, el bloqueo de research V2-R3: `$inc` atómico, bloqueo al 5.º fallo, sin comparar la contraseña mientras dure y contador a 0 al acertar.
- [x] T017 [US1] Crea `backend/src/controllers/profileController.js`:
  - `updateProfile`: cambia el nombre; desde M5, actualiza también `Review.author_name` del usuario.
  - `changePassword`: en una transacción, comprueba la contraseña actual, guarda el hash nuevo, hace `$inc token_version`, audita `password_change` con `before` y `after` nulos y emite una cookie nueva.

  Crea `backend/src/routes/profileRoutes.js` (`PATCH /me` y `POST /me/password`, acceso `cuenta`, `POST` con `authRateLimit`). Añade `POST /auth/register` a `backend/src/routes/authRoutes.js` (con `authRateLimit` y `validate`), haz que `GET /auth/me` acepte `user`, `store` y `admin`, y monta todo en `backend/src/routes/index.js`.
- [x] T018 [P] [US1] Añade `register`, `updateProfile` y `changePassword` a `frontend/src/services/authService.js` y a `frontend/src/context/AuthContext.jsx`.
- [x] T019 [US1] Crea `frontend/src/pages/RegisterPage.jsx` (nombre, correo, contraseña y confirmación; validación con el mismo mensaje que la API; errores por campo; navega a `next` o a `/`) y `frontend/src/pages/ProfilePage.jsx` (datos de la cuenta, formulario de nombre, formulario de contraseña con la actual y la nueva; los accesos a favoritos, reservas, reseñas y solicitud aparecen como enlaces deshabilitados hasta sus módulos).
- [x] T020 [US1] Reescribe `frontend/src/components/NavBar.jsx` con los enlaces de cada rol de [ui-routes.md](./contracts/ui-routes.md#navegación-por-rol-navbar) y un menú desplegable por debajo de 768 px. Si se acerca a las 300 líneas, separa `NavLinks.jsx` y `MobileMenu.jsx`. Los enlaces de módulos futuros se añaden en su módulo. Registra `/register`, `/me` y `/account` en `frontend/src/routes.jsx`.

**Checkpoint (fin de M1)**: historia 1 completa; `authorization.test.js` en verde para las rutas existentes; informe del módulo.

---

## Phase 4: M2. Catálogo, navegación y búsqueda (US2, Priority: P1)

**Goal**: FR-009 a FR-018.

**Independent Test**: la historia 2 de spec.md con los datos de `seed:demo`.

### Pruebas

- [x] T021 [P] [US2] Escribe `backend/tests/integration/books.catalog.v2.test.js`:
  - Libro sin ISBN → `201`; dos sin ISBN conviven; dos con el mismo ISBN → `409 ISBN_TAKEN`.
  - `cover_url` `http://` → `400`.
  - `available=true` excluye los agotados y los de librerías suspendidas.
  - `min_price` y `max_price` incluyen un libro con ofertas de 100 y 300 para el rango 150–350, y lo excluyen para el rango 120–180.
  - `sort=newest` ordena por `created_at` descendente.
  - La ficha solo lista ofertas de librerías activas, con `can_reserve`.
  - `price_cents` es opcional.
- [x] T022 [P] [US2] Escribe `backend/tests/integration/books.duplicates.test.js`:
  - ISBN igual con guiones → `match: 'isbn'`.
  - Título «Cien Años de Soledad» y autor «García Márquez» frente a uno existente → `exact`; «Cien años» → `similar`.
  - `POST /books` sin ISBN con candidatos → `409 POSSIBLE_DUPLICATES`; con `confirm_distinct: true` → `201`.
  - Nunca se modifica el libro existente.
- [x] T023 [P] [US2] Escribe `backend/tests/unit/services/offerStatsService.test.js` (precios sin repetir, solo tiendas activas, `available_offers` y `min_price_cents` `null` si no hay ofertas) y `backend/tests/unit/services/duplicateService.test.js`.
- [x] T024 [P] [US2] Escribe `backend/tests/unit/controllers/booksController.test.js` (T040 pendiente de V1, con los filtros nuevos) y `backend/tests/unit/controllers/adminBooksController.test.js` (T055 pendiente de V1).
- [x] T025 [P] [US2] Escribe `frontend/tests/pages/HomePage.test.jsx` (tres secciones y estados vacíos), actualiza `frontend/tests/pages/CatalogPage.test.jsx` (filtros en la URL, «Limpiar filtros» y «Explorar categorías») y `frontend/tests/pages/BookDetailPage.test.jsx` (portada genérica si falla, ofertas, aviso «no hay existencias»), y escribe `frontend/tests/components/PriceRangeFilter.test.jsx` (pesos ↔ centavos, mínimo ≤ máximo).

### Implementación

- [x] T026 [US2] En `backend/src/models/Book.js`, según [data-model.md](./data-model.md#book-books-cambios):
  - `isbn` opcional («Si no hay ISBN, el campo no existe en el documento»).
  - `price_cents` opcional.
  - `cover_url` («Opcional; `https://…`, como mucho 500 caracteres»).
  - `created_by_store_id` (`null` por defecto).
  - Los derivados `offer_prices`, `available_offers` (0), `min_price_cents` (`null`), `favorites_count` (0), `rating_avg` (`null`), `rating_users` (0) y `reviews_count` (0).
  - Sustituye el índice `{isbn: 1}` único por el parcial `{isbn: {$type: 'string'}}` y añade los índices de data-model.
  - `toJSON` no expone `offer_prices`.
- [x] T027 [US2] En `backend/src/models/StoreBook.js`:
  - `store_price_cents` obligatorio («≥ 0, entero»).
  - `local_description` («hasta 2000 caracteres»), `edition_notes` («hasta 300 caracteres») e `item_condition` (enum `new` o `used`, por defecto `new`).
  - `effectivePriceOf` devuelve `store_price_cents`.
  - En el mismo cambio, haz que el precio sea obligatorio en `storeBookCreateSchema` de `backend/src/validators/storeValidators.js` (en el `PATCH`, `store_price_cents: null` pasa a ser `400`) y en `frontend/src/pages/admin/StoreInventoryPage.jsx` y `frontend/src/utils/storeForm.js` de V1, para que la interfaz de inventario siga funcionando hasta que M3 la traslade.
  - En `backend/src/models/Store.js`: `owner_user_id` (índice único parcial), `status` (`active` o `suspended`, por defecto `active`), `suspended_at`, `suspension_reason` (≤ 500) y `pickup_window_days` («Entero de 1 a 14, 3 por defecto»).
- [x] T028 [US2] Crea `backend/src/services/offerStatsService.js` con `refreshBookOffers(bookId, session)` (research V2-R6) y `refreshStoreOffers(storeId, session)`. Llama a `refreshBookOffers` desde `storeBooksController.js` (alta, cambio y baja) y desde `cascadeService.js`. En `updateStoreBook`, la actualización de stock pasa a ser condicional `{reserved_count: {$lte: stock}}` (deuda 2 de la auditoría).
- [x] T029 [US2] Crea `backend/src/services/duplicateService.js` con `findDuplicates({isbn, title, authorNames, excludeId})` (research V2-R5; como mucho 10 candidatos; usa `containsRegExp` y `normalizeSearch`).
- [x] T030 [US2] En `backend/src/validators/bookValidators.js`:
  - `isbn` opcional y anulable.
  - `cover_url` («`https://…`, como mucho 500 caracteres»), `price_cents` opcional y `confirm_distinct` opcional.
  - `listBooksQuerySchema` con `available` (`'true'`), `min_price` y `max_price` (enteros ≥ 0, mínimo ≤ máximo) y `sort` (`title` o `newest`).
  - `duplicatesQuerySchema`.
- [x] T031 [US2] En `backend/src/controllers/booksController.js`:
  - Los filtros nuevos de `buildCatalogFilter`.
  - `sort`.
  - `loadBookDetail` con `offers` solo de tiendas `active` y los campos de [contracts/rest-api.md § Catálogo](./contracts/rest-api.md#catálogo-m2).

  En `backend/src/utils/serializers.js`, actualiza `toBookSummary`, `toBookDetail` y crea `toOffer`, sin pasar de 300 líneas (si hace falta, separa `bookSerializers.js`).
- [x] T032 [US2] En `backend/src/controllers/adminBooksController.js`, en `createBook`:
  - Comprueba duplicados: `409 ISBN_TAKEN` con `details.existing_book_id`, o `409 POSSIBLE_DUPLICATES` sin `confirm_distinct`.
  - Acepta el acceso de una librería activa (`created_by_store_id`), que M3 conecta.
  - Añade `getDuplicates`.

  En `backend/src/routes/booksRoutes.js`, añade `GET /duplicates` (antes de `/:id`) y deja `POST /` como admin hasta M3. `PATCH` y `DELETE` siguen siendo solo admin.
- [x] T033 [US2] Crea `backend/src/scripts/migrateV2.js` con los pasos 1 a 5 de [data-model.md § Migración](./data-model.md#migración-de-v1-a-v2). Debe ser idempotente, ejecutarse por defecto en simulación, usar `--apply` para escribir y `--rollback` para revertir los pasos que lo permiten, imprimir cuentas antes y después y negarse a ejecutarse con `NODE_ENV=production` sin `--force`. Añade el script `migrate:v2` a `backend/package.json` y a la raíz. **No se ejecuta sobre Atlas en esta tarea.** Escribe `backend/tests/integration/migrateV2.test.js` sobre datos estilo V1 en memoria: simulación sin cambios, aplicación correcta, segunda aplicación sin cambios y reversión.
- [x] T034 [US2] Actualiza `backend/src/scripts/seedDemo.js` y `backend/src/scripts/demoData.js`: todas las ofertas con `store_price_cents`, algunas portadas https de ejemplo y algunos libros sin ISBN. Debe seguir siendo idempotente.
- [x] T035 [P] [US2] En `frontend/src/services/booksService.js`, añade `getDuplicates` y los parámetros nuevos de `listBooks`. _(Aplazado con aprobación: `rankingsService.js` se crea en M6, porque sus endpoints aún no existen; la portada muestra estados vacíos.)_
- [x] T036 [P] [US2] Crea en `frontend/src/components/`: `CategorySelect.jsx` (un `select` accesible con «Todas»), `AuthorFilter.jsx` (reutiliza `EntityPicker`), `PriceRangeFilter.jsx` (en pesos), `AvailabilityToggle.jsx`, `BookCover.jsx` (research V2-R16) y `OfferList.jsx` (sustituye a `StoreAvailabilityList.jsx`, con la ficha local).
- [x] T037 [US2] Crea `frontend/src/pages/HomePage.jsx` (la búsqueda navega a `/books?q=`; Mejor calificados, Populares y Novedades con 6 libros cada una y su estado vacío) y `frontend/src/pages/CategoriesPage.jsx`. Adapta `frontend/src/pages/CatalogPage.jsx` y `frontend/src/hooks/useBooks.js` a los filtros nuevos, `BookCard.jsx` (portada, precio «desde», aviso de agotado y calificación) y `BookDetailPage.jsx` (portada, calificación, `OfferList`). Registra `/`, `/books` y `/categories` en `frontend/src/routes.jsx`.
- [x] T038 [US2] Adapta `frontend/src/pages/admin/BookFormPage.jsx` y `frontend/src/utils/bookForm.js`: ISBN y precio de referencia opcionales, `cover_url` con vista previa, y avisos de duplicados con las opciones «Usar este libro» y «Es un libro distinto», que envía `confirm_distinct`.
- [x] T104 [US2] Adapta las pruebas de V1 a las reglas de M2 (es una tarea añadida tras `speckit-analyze`; se numera al final para no cambiar las referencias):
  - `backend/tests/integration/books.admin.test.js`: el ISBN y el precio ya no son obligatorios.
  - `backend/tests/integration/books.public.test.js`: `stores` pasa a ser `offers`, solo de tiendas activas, con `price_cents` de la librería.
  - `backend/tests/integration/stores.test.js`: el precio es obligatorio en las asociaciones.
  - `backend/tests/integration/seed.test.js`.
  - En el frontend: `BookDetailPage.test.jsx`, `BookFormPage.test.jsx`, `StoreInventoryPage.test.jsx`, `bookForm.test.js` y `storeForm.test.js`.

  Cada prueba que se elimine o cambie de expectativa se lista en el informe de M2 con su motivo.

**Checkpoint (fin de M2)**: historia 2 completa. La migración probada solo en memoria; **ejecutarla en la base aislada (D8) requiere autorización aparte**. Informe del módulo.

---

## Phase 5: M3. Cuentas de librerías e inventario (US3, Priority: P1)

**Goal**: FR-017, FR-019 a FR-025.

**Independent Test**: la historia 3 de spec.md.

### Pruebas

- [x] T039 [P] [US3] Escribe `backend/tests/integration/storeApplications.test.js`:
  - Un lector solicita → `201 pending`; una segunda → `409 APPLICATION_PENDING`.
  - El administrador aprueba: el rol pasa a `store`, se crea `Store` con `owner_user_id` y `pickup_window_days: 3`, se audita `approve`, `role_change` y `store`/`create` y se notifica.
  - Rechazar sin `reason` → `400`; con motivo → `rejected`, el lector lo ve y puede volver a solicitar.
  - Aprobar dos veces → `409 INVALID_TRANSITION`.
  - Una librería o un anónimo no puede aprobar.
- [x] T040 [P] [US3] Escribe `backend/tests/integration/myStore.test.js`:
  - Alta, cambio y baja de ofertas con `refreshBookOffers` comprobado en la ficha pública.
  - `STOCK_BELOW_RESERVED` y `HAS_ACTIVE_RESERVATIONS` con `reserved_count` del *fixture*.
  - Cambio de la ficha local sin tocar `Book` ni la oferta de otra tienda.
  - `pickup_window_days` 0 o 15 → `400`.
  - Una librería suspendida → `403 STORE_SUSPENDED` en las escrituras.
  - `POST /books` por una librería registra `created_by_store_id` y respeta los duplicados.
  - `PATCH /books/:id` por una librería → `403`.
- [x] T041 [P] [US3] Escribe `backend/tests/integration/storeIsolation.test.js`: con las librerías A y B, A no puede leer ni modificar las ofertas de B por ninguna ruta (con el `bookId` de un libro que solo tiene B → `404`); un `store_id` en el cuerpo se rechaza con `400` por el esquema estricto; A no puede acceder a `/api/stores`.
- [x] T042 [P] [US3] Escribe `backend/tests/integration/adminStores.test.js` (listado con `owner=none`, `assignOwner` a un lector y `409 STORE_HAS_OWNER`) y `backend/tests/unit/controllers/` para `storeApplicationsController`, `myStoreController`, `myStoreBooksController` y `adminStoresController`, con modelos mockeados (incluye T068 pendiente de V1).
- [x] T043 [P] [US3] Escribe `frontend/tests/pages/StoreApplicationPage.test.jsx`, `frontend/tests/pages/store/StoreInventoryPage.test.jsx` (adapta la prueba de V1), `frontend/tests/pages/store/ProposeBookPage.test.jsx` (flujo de duplicados) y `frontend/tests/pages/admin/ApplicationsPage.test.jsx`.

### Implementación

- [x] T044 [P] [US3] Crea `backend/src/models/StoreApplication.js` según [data-model.md](./data-model.md#storeapplication-store_applications-nueva): `store_name` 1–150, `address` 1–300, `opening_hours` 1–300, `phone` obligatorio con el patrón de V1, `message` hasta 1000, `status` `pending`, `approved` o `rejected`, `rejection_reason` 1–500, `decided_by`, `decided_at` y `store_id`. Índices `{user_id: 1}` único y parcial con `{status: 'pending'}`, y `{status: 1, created_at: -1}`. Exporta el modelo en `backend/src/models/index.js`.
- [x] T045 [P] [US3] Crea `backend/src/middlewares/loadOwnStore.js` (research V2-R1, `403 NO_STORE`) y `backend/src/middlewares/requireActiveStore.js` (`403 STORE_SUSPENDED`, con el mensaje «Tu librería está suspendida»).
- [x] T046 [US3] Crea `backend/src/services/storeLifecycleService.js` con `approveApplication`, `rejectApplication` y `assignOwner` (research V2-R14), todo en una transacción y auditado. `approveApplication` registra tres entradas: `store_application`/`approve`, `user`/`role_change` y **`store`/`create`** (principio VII). La notificación se conecta en M4 con un comentario de punto de extensión, o directamente si M4 ya existe. `toUserMe` completa `store: {id, name, status}`.
- [x] T047 [US3] Crea `backend/src/validators/storeApplicationValidators.js` y `backend/src/controllers/storeApplicationsController.js` (`create`, `listMine`, `listAll`, `approve` y `reject`), y `backend/src/routes/storeApplicationsRoutes.js` con el acceso de [contracts/rest-api.md § Solicitudes](./contracts/rest-api.md#solicitudes-de-librería-m3).
- [x] T048 [US3] Crea `backend/src/validators/myStoreValidators.js` (estrictos, sin `store_id`) y `backend/src/controllers/myStoreController.js` (`getMyStore` y `updateMyStore`) y `backend/src/controllers/myStoreBooksController.js`, que reutiliza la lógica de `storeBooksController.js` de V1 con `req.store._id`. Luego **borra** `storeBooksController.js` y sus rutas de `/stores/:id/books`. Crea `backend/src/routes/myStoreRoutes.js`.
- [x] T049 [US3] Reescribe `backend/src/controllers/storesController.js` como `adminStoresController.js`: `list` con los filtros `status` y `owner`, `get`, `assignOwner`, `getDeletionImpact` y `delete`. Quita `create` y `update` (el plan aprobado). `suspend` y `activate` llegan en M4. Reescribe `backend/src/routes/storesRoutes.js` y monta todo en `backend/src/routes/index.js`.
- [x] T050 [US3] En `backend/src/routes/booksRoutes.js`, abre `POST /books` y `GET /books/duplicates` a `store` (con `loadOwnStore` y `requireActiveStore`) y a `admin`. El controlador fija `created_by_store_id`.
- [x] T051 [P] [US3] Crea `frontend/src/services/storeApplicationsService.js` y `frontend/src/services/myStoreService.js`, y adapta `frontend/src/services/storesService.js` a las rutas de administración de V2.
- [x] T052 [US3] Crea `frontend/src/pages/StoreApplicationPage.jsx` y activa su enlace en `ProfilePage`. Crea `frontend/src/pages/store/StoreDashboardPage.jsx`, `StoreInventoryPage.jsx` (mueve y adapta la de V1, con la ficha local), `ProposeBookPage.jsx` (reutiliza el formulario de libro con duplicados) y `StoreSettingsPage.jsx`.
- [x] T053 [US3] Crea `frontend/src/pages/admin/ApplicationsPage.jsx` (aprobar o rechazar con el motivo en un diálogo) y adapta `frontend/src/pages/admin/AdminStoresPage.jsx` (propietario, estado y asignar). Borra `frontend/src/pages/admin/StoreFormPage.jsx`, `frontend/src/pages/admin/StoreInventoryPage.jsx` y sus pruebas de V1. Registra las rutas `/me/storeApplication`, `/store/*` y `/admin/applications` en `frontend/src/routes.jsx` y el enlace «Mi librería» en `NavBar`.
- [x] T054 [US3] Amplía `seedDemo.js`: un lector demo, una librería demo con propietario (contraseñas solo desde variables de entorno opcionales `DEMO_PASSWORD`; si falta, no se crean cuentas) y una solicitud pendiente.
- [x] T105 [US3] Retira o reescribe las pruebas de V1 que usan rutas eliminadas en M3 (es una tarea añadida tras `speckit-analyze`):
  - `backend/tests/integration/stores.test.js`: el CRUD de tiendas y `/stores/:id/books` pasan a `adminStores.test.js` y `myStore.test.js`.
  - La parte de `storeBooksController` en `backend/tests/unit/controllers.test.js`.
  - `frontend/tests/pages/StoreFormPage.test.jsx`, `frontend/tests/pages/StoreInventoryPage.test.jsx` y `frontend/tests/pages/AdminStoresPage.test.jsx`.
  - `frontend/tests/services/services.test.js` (en lo que toca a las tiendas).

  Ningún caso de V1 que siga siendo válido en V2 se pierde: se traslada. El informe de M3 lista cada traslado.

**Checkpoint (fin de M3)**: historia 3 completa; `storeIsolation.test.js` en verde; informe y propuesta de `security-review`.

---

## Phase 6: M4. Reservas, notificaciones y suspensión (US4 y parte de US8, Priority: P1)

**Goal**: FR-026 a FR-038.

**Independent Test**: la historia 4 y el escenario 2 de la historia 8.

### Pruebas

- [x] T055 [P] [US4] Escribe `backend/tests/integration/reservations.reader.test.js`:
  - Crear → `pending`, y `available` **no** cambia.
  - Librería suspendida o libro fuera de su inventario → `404`.
  - Una oferta con `available = 0` → `409 OUT_OF_STOCK`, sin crear la reserva ni cambiar `reserved_count` (FR-026).
  - `DUPLICATE_RESERVATION`; la 6.ª reserva activa → `RESERVATION_LIMIT`.
  - Cancelar una pendiente (sin efecto en el stock) y una aceptada (libera la unidad).
  - Cancelar la de otro → `404`; cancelar dos veces → `409 INVALID_TRANSITION`.
- [x] T056 [P] [US4] Escribe `backend/tests/integration/reservations.store.test.js`:
  - `accept` → `accepted`, `reserved_count +1`, `pickup_deadline` según `pickup_window_days`, notificación y auditoría.
  - `accept` sin stock → `409 OUT_OF_STOCK` y la reserva sigue `pending`.
  - `reject`.
  - `cancel` sin `note` → `400`.
  - `pickup` → `stock −1` y `reserved_count −1`.
  - `pickup` de una pendiente → `409`.
  - La librería B no puede actuar sobre las reservas de A (`404`).
  - Filtro por estado.
- [x] T057 [P] [US4] Escribe `backend/tests/integration/reservations.concurrency.test.js` (SC-005):
  - Stock 1 y 20 pendientes de lectores distintos; 20 `accept` simultáneos con `Promise.all` → exactamente 1 `200` y 19 `409 OUT_OF_STOCK`, `reserved_count === 1` y 19 siguen `pending`.
  - Una cancelación del lector y un `pickup` simultáneos sobre una aceptada → un solo estado final y el contador coherente (sin doble liberación).
  - `runExpiration` y un `pickup` simultáneos sobre una aceptada con el plazo vencido → un solo estado final; la unidad se libera o se descuenta una sola vez.
- [x] T058 [P] [US4] Escribe `backend/tests/unit/services/reservationTransitions.test.js` (tabla completa de transiciones válidas e inválidas) y `backend/tests/unit/jobs/expireReservations.test.js`, con la base en memoria:
  - Una pendiente de más de 7 días → `expired` sin tocar el stock.
  - Una aceptada vencida → `expired` con la unidad liberada.
  - Ejecutado dos veces → una sola transición y una sola auditoría.
  - Vencimiento al leer en `GET /reservations/mine`.
- [x] T059 [P] [US4] Escribe `backend/tests/integration/notifications.test.js` (se crean en cada transición de [data-model.md](./data-model.md#transiciones-fr-028-a-fr-032), `unreadCount`, `read`, `readAll` y que nadie ve las de otro) y `backend/tests/integration/storeSuspension.test.js`:
  - Suspender: las pendientes → `rejected` con `store_suspended` y aviso; las aceptadas siguen y `pickup` funciona; `accept` y las escrituras de inventario → `403 STORE_SUSPENDED`; la ficha pública ya no muestra la tienda; se audita.
  - Activar: todo se restablece y el historial está intacto.
- [x] T060 [P] [US4] Escribe `backend/tests/integration/reservations.cascade.test.js`: retirar un libro o una tienda con reservas activas → `cancelled` con `book_removed` o `store_removed`, aviso y contadores liberados; las reservas conservan las copias.
- [x] T061 [P] [US4] Escribe las pruebas unitarias de `reservationsController`, `myStoreReservationsController` y `notificationsController`, y `frontend/tests/components/ReserveButton.test.jsx`, `frontend/tests/pages/MyReservationsPage.test.jsx`, `frontend/tests/pages/store/StoreReservationsPage.test.jsx` y `frontend/tests/components/NotificationBell.test.jsx` (*polling* con temporizadores simulados que se detiene con la pestaña oculta).

### Implementación

- [x] T062 [P] [US4] Crea `backend/src/models/Reservation.js` y `backend/src/models/Notification.js` exactamente según [data-model.md](./data-model.md#reservation-reservations-nueva), con los enums `status` y `close_reason` y el `type` literales, `close_note` 1–500, `message` hasta 300 y todos los índices, incluido el único parcial `{is_active: true}`. Expórtalos en `models/index.js`.
- [x] T063 [US4] Crea `backend/src/services/notificationService.js` con `notify(userIds, {type, message, link, entityType, entityId}, session)`.
- [x] T064 [US4] Crea `backend/src/services/reservationTransitions.js` (la tabla de transiciones y los efectos de cada una) y `backend/src/services/reservationService.js`:
  - `createReservation`.
  - `transition(reservationId, to, {actor, storeId?, note?})` con actualización condicional y research V2-R7.
  - `expireOverdue(filter, session)`.
  - `closeActiveFor(filter, reason, actorId, session)` para las cascadas y la suspensión.
  - `toPublic`.

  Cada archivo por debajo de 300 líneas.
- [x] T065 [US4] Crea `backend/src/jobs/expireReservations.js` (`runExpiration(now)` y `startExpirationJob()`, con lotes de 100). Arráncalo en `backend/src/server.js` después de conectar y páralo en el cierre. Añade `jobs` al `include` de la cobertura en `backend/vitest.config.js`.
- [x] T066 [US4] Crea `backend/src/validators/reservationValidators.js`, `backend/src/controllers/reservationsController.js` (lector), `backend/src/controllers/myStoreReservationsController.js` (librería: `pickup` sin `requireActiveStore`) y `backend/src/controllers/notificationsController.js`, y sus rutas en `backend/src/routes/reservationsRoutes.js`, en `myStoreRoutes.js` y en `backend/src/routes/notificationsRoutes.js`.
- [x] T067 [US4] Añade `suspendStore` y `activateStore` a `storeLifecycleService.js` (research V2-R14 y D7), y `suspend` y `activate` a `adminStoresController.js` y `storesRoutes.js`. Conecta las notificaciones pendientes de M3 (aprobación y rechazo). _(Incluye las correcciones B1 y B3 de la revisión de seguridad de M3: la tienda se comprueba dentro de la transacción de cada escritura de `/myStore`; ver research V2-R18.)_
- [x] T068 [US4] Extiende `backend/src/services/cascadeService.js` con `closeActiveFor` y actualiza los dos `getDeletionImpact` para que cuenten las reservas activas.
- [x] T069 [P] [US4] Crea `frontend/src/services/reservationsService.js`, `frontend/src/services/notificationsService.js`, `frontend/src/utils/reservationStatusLabel.js` (estados: Pendiente, Aceptada, Rechazada, Cancelada, Recogida y Vencida; y los motivos en español de `close_reason`) y `frontend/src/utils/formatDate.js` (T034 pendiente de V1). _(formatDate.js ya existía desde M3 y se reutiliza.)_
- [x] T070 [US4] Crea `frontend/src/context/NotificationsContext.jsx` (contador y *polling* cada `NOTIFICATION_POLL_MS` solo con la pestaña visible), `frontend/src/components/NotificationBell.jsx` y `frontend/src/pages/NotificationsPage.jsx`.
- [x] T071 [US4] Crea `frontend/src/components/StatusBadge.jsx` y `frontend/src/components/ReserveButton.jsx` (un anónimo va a `/login?next=`; oculto si no hay stock; confirmación con el precio), intégralo en `OfferList.jsx`, y crea `frontend/src/pages/MyReservationsPage.jsx` y `frontend/src/pages/store/StoreReservationsPage.jsx` (acciones según el estado, el motivo obligatorio al cancelar y el aviso de suspensión).
- [x] T072 [US4] Añade a `frontend/src/pages/admin/AdminStoresPage.jsx` las acciones «Suspender» (con el motivo y el impacto de las reservas pendientes) y «Activar». Registra las rutas `/me/reservations`, `/store/reservations` y `/notifications` y sus enlaces en `NavBar`.

**Checkpoint (fin de M4)**: historia 4 completa; concurrencia en verde; informe y propuesta de `security-review`.

---

## Phase 7: M5. Favoritos, reseñas y reportes del lector (US5, US6 y US7, Priority: P2)

**Goal**: FR-039, FR-041 a FR-045 y FR-047.

**Independent Test**: los escenarios 1, 2, 5 y 6 de US5; los escenarios 1 a 5 de US6; y los escenarios 1 y 2 de US7.

### Pruebas

- [x] T073 [P] [US5] Escribe `backend/tests/integration/favorites.test.js`:
  - `PUT` dos veces → un documento y `favorites_count === 1`; `DELETE` dos veces → 0.
  - Un libro inexistente → `404`.
  - Cada lector ve solo los suyos; una librería o un admin → `403`.
  - Retirar el libro borra los favoritos.
  - `is_favorite` aparece en `GET /books` con sesión de lector.
- [x] T074 [P] [US6] Escribe `backend/tests/integration/reviews.test.js`:
  - Calificación 0 o 6, o comentario vacío o de 2001 caracteres → `400`.
  - Dos reseñas del mismo usuario (2 y luego 5) → `rating_avg 5`, `rating_users 1`, `reviews_count 2` y la primera con `is_current: false`.
  - Editar la vigente recalcula; editar la anterior no cambia el promedio.
  - Borrar la vigente vuelve a la anterior.
  - Editar o borrar la de otro → `404`.
  - `GET /books/:id/reviews` no muestra las borradas.
  - Una librería → `403` al publicar.
- [x] T075 [P] [US6] Escribe `backend/tests/integration/ratingConsistency.test.js` (SC-007): 200 operaciones aleatorias de crear, editar, borrar y ocultar sobre 3 libros y 8 usuarios con semilla fija, y al final `rating_avg`, `rating_users`, `reviews_count` y `favorites_count` iguales al recálculo independiente en la prueba.
- [x] T076 [P] [US7] Escribe `backend/tests/integration/reviewReports.test.js`: cada motivo válido; `other` sin `description` → `400`; reportar la propia → `400`; dos veces → `409 ALREADY_REPORTED`; un anónimo → `401`.
- [x] T077 [P] [US6] Escribe las pruebas unitarias de `ratingService`, `favoriteService`, `favoritesController`, `reviewsController` y `reviewReportsController`, y las del frontend `frontend/tests/hooks/useFavorites.test.jsx` (*toggle* optimista que se revierte si falla), `frontend/tests/components/ReviewForm.test.jsx`, `frontend/tests/components/ReportDialog.test.jsx` y `frontend/tests/pages/MyReviewsPage.test.jsx`.

### Implementación

- [x] T078 [P] [US5] Crea `backend/src/models/Favorite.js`, `backend/src/models/Review.js` y `backend/src/models/ReviewReport.js` según [data-model.md](./data-model.md#review-reviews-nueva): `rating` «Entero de 1 a 5», `comment` «De 1 a 2000 caracteres», `status` `visible`, `hidden` o `deleted`, `reason` `harassment`, `spam`, `offensive`, `false_information`, `off_topic` u `other`, `description` «Obligatorio si `reason = other`; 1–500», `resolution` `hidden`, `unhidden`, `deleted` o `dismissed`, y todos los índices.
- [x] T079 [US5] Crea `backend/src/services/favoriteService.js` (`addFavorite` y `removeFavorite` con `$inc` condicional, research V2-R11), `backend/src/controllers/favoritesController.js` y `backend/src/routes/favoritesRoutes.js`. En `booksController.js`, aplica `optionalAuthenticate` y calcula `is_favorite` con una sola consulta por página (T112 de V1).
- [x] T080 [US6] Crea `backend/src/services/ratingService.js` (`recomputeBookRating`, research V2-R10), `backend/src/validators/reviewValidators.js`, `backend/src/controllers/reviewsController.js` (`listForBook` con `is_current`, `create`, `listMine`, `update` y `remove`) y `backend/src/routes/reviewsRoutes.js` (`/books/:id/reviews` y `/reviews`). En `profileController.updateProfile`, actualiza `author_name`.
- [x] T081 [US7] Crea `backend/src/controllers/reviewReportsController.js` (`create`) y su ruta `POST /reviews/:id/reports`. Añade `report_reasons` y `min_top_rated_users` a `configController.getConfig`.
- [x] T082 [US5] Extiende `cascadeService.deleteBookCascade` para que borre los `Favorite`, las `Review` y los `ReviewReport` del libro, y `getDeletionImpact` para que cuente `favorites` y `reviews`.
- [x] T083 [P] [US5] Crea `frontend/src/services/favoritesService.js`, `frontend/src/services/reviewsService.js` y `frontend/src/hooks/useFavorites.js` y `frontend/src/hooks/useReviews.js`.
- [x] T084 [US5] Crea `frontend/src/components/FavoriteButton.jsx` (`aria-pressed`; un anónimo va a `/login?next=`), intégralo en `BookCard.jsx` y `BookDetailPage.jsx`, y crea `frontend/src/pages/MyFavoritesPage.jsx` con su estado vacío «Explorar el catálogo».
- [x] T085 [US6] Crea `frontend/src/components/RatingStars.jsx` (lectura y entrada accesible con `radiogroup`), `ReviewList.jsx` (marca «Historial» en las no vigentes), `ReviewForm.jsx` y `ReportDialog.jsx` (motivos de `GET /config`; «Otro» exige descripción). Intégralos en `BookDetailPage.jsx`, dividiéndola si se acerca a 300 líneas, y crea `frontend/src/pages/MyReviewsPage.jsx`.
- [x] T086 [US5] Activa en `ProfilePage` los enlaces a favoritos, reservas y reseñas. Registra `/me/favorites` y `/me/reviews` y los enlaces de `NavBar`. Amplía `seedDemo.js` con favoritos y reseñas de ejemplo solo si existen cuentas demo (T054).

**Checkpoint (fin de M5)**: favoritos, reseñas y reportes completos; consistencia en verde; informe del módulo.

---

## Phase 7b: Ajustes aprobados antes de M6 (pedidos por el usuario el 2026-10-23)

**Goal**: cambios que el usuario pidió tras revisar M4, M5 y la revisión de seguridad de M3. Se implementan **antes de M6**, cuando el usuario lo indique. Cada tarea lleva pruebas, como el resto.

**Decisiones del usuario (2026-10-24)** sobre las dudas que quedaban abiertas:

- **T111, alcance**: pasan por revisión los precios de más de $3,000 de las **ofertas** de las librerías (`store_price_cents`), tanto al **dar de alta** una oferta como al **subir** el precio de una oferta existente, y también el **precio de referencia** (`price_cents`) cuando una librería propone un libro nuevo. Los precios que fija el administrador no se revisan, porque él es quien revisa.
- **T111, mientras se revisa**: una oferta nueva en revisión no se muestra al público ni se puede reservar. Si era una subida, se sigue mostrando con el **precio anterior** hasta que el administrador decida. En un libro propuesto, el libro se publica sin precio de referencia hasta que se apruebe (es opcional y no se muestra como precio de venta).
- **T112**: al asignar una tienda, la solicitud pendiente del lector pasa a **aprobada**, vinculada a la tienda asignada, y el lector recibe la notificación de aprobación. Sustituye la decisión de M3 de rechazarla automáticamente (research V2-R14).
- **T108**: los dominios de portadas permitidos son una **lista fija en configuración**, en la variable de entorno `COVER_HOSTS` (por ejemplo, `covers.openlibrary.org,books.google.com`). La misma lista alimenta la CSP y la validación de `cover_url` en la API. Cambiarla requiere reiniciar la API.

### Tareas

- [x] T106 [US4] **Panel de notificaciones desplegable**: la campana va junto al enlace del perfil. Al pulsarla se despliega un panel con tarjetas pequeñas, en la misma página y sin abrir otra ventana ni navegar. El panel muestra todas las notificaciones del sistema guardadas en `notifications` (de la más reciente a la más antigua, paginadas o con «Cargar más»), permite marcar una o todas como leídas y enlaza a su destino. Es accesible: botón con `aria-expanded`, cierre con Esc y con un clic fuera, y foco gestionado. La página `/notifications` de M4 se mantiene como «Ver todas».
- [x] T107 [US3] **`POST /books` de una librería**: dentro de la transacción del alta, comprobar que la tienda sigue activa con `lockActiveOwnStore` (amplía la corrección B1 de la revisión de seguridad de M3). Si ya no lo está, responder `403 STORE_SUSPENDED` o `403 NO_STORE`.
- [x] T108 [US2] **CSP para las portadas**: añadir una *Content Security Policy* a la SPA (y a la API con `helmet`) con `img-src` limitado a `'self'`, `data:` y los dominios de portadas que se aprueben. Validar `cover_url` contra esa misma lista en la API, para que no se guarden portadas que luego la CSP bloquearía. Hallazgo informativo I3 de la revisión de seguridad de M3.
- [x] T109 [US3] **Tope de stock**: como mucho 50 unidades por oferta (`StoreBook.stock`), en el modelo, en los validadores zod de `/myStore/books` y en la validación del cliente (`parseInventoryInput`). Hallazgo informativo I4.
- [x] T110 [US3] **Tope de precio**: ningún precio puede superar $10,000.00 (1 000 000 centavos), ni el de las ofertas (`store_price_cents`) ni el de referencia del libro (`price_cents`). Va en el modelo, en los validadores y en el cliente. Hallazgo informativo I4.
- [x] T111 [US3, US8] **Revisión de precios altos**: un alta con un precio mayor de $3,000.00 (300 000 centavos) queda pendiente de revisión del administrador. El administrador la aprueba, y se publica con ese precio, o la rechaza con un mensaje que explica el motivo y los detalles; ese mensaje le llega a la librería como notificación (T106). Necesita un estado de revisión en el modelo, la cola de revisión en el panel de administración, la auditoría de la decisión y las pruebas. Ver las decisiones de arriba.
- [x] T112 [US3, US8] **Solicitud obligatoria para asignar una tienda**: `POST /stores/:id/assignOwner` solo acepta un lector con una solicitud de librería **pendiente** (hasta ahora aceptaba cualquier lector activo). Si no la tiene, responde `400` en `user_id`. Hallazgo informativo I5. Ver la decisión de arriba sobre el estado final de esa solicitud.

**Checkpoint**: lint, pruebas y build en verde; `research.md` y los contratos actualizados con las decisiones; informe para el usuario antes de empezar M6.

---

## Phase 8: M6. Rankings, moderación y panel de administración (US5, US6, US7 y US8, Priority: P2)

**Goal**: FR-040, FR-046 y FR-048 a FR-053.

**Independent Test**: los escenarios 3 y 4 de US5, 6 y 7 de US6, 3 a 6 de US7, y US8 completa.

### Pruebas

- [x] T087 [P] [US5] Escribe `backend/tests/integration/rankings.test.js`:
  - Popular: el orden por `favorites_count` y el empate alfabético («Aura» antes que «Zorba»); las reseñas y las reservas no influyen; excluye 0.
  - Mejor calificados: 4 usuarios → no aparece, 5 → aparece; el desempate es el de FR-046; un usuario con 3 reseñas cuenta una vez; las reseñas ocultas no cuentan.
  - Listas vacías con `items: []`.
- [x] T088 [P] [US7] Escribe `backend/tests/integration/moderation.test.js`:
  - `hide` → la reseña desaparece de `GET /books/:id/reviews` y deja de contar, y el autor la ve «en revisión».
  - `unhide` restablece.
  - `delete` → el documento y sus reportes desaparecen, los resúmenes se recalculan y el `AuditLog` `delete_permanent` no contiene `comment`.
  - `dismiss` deja la reseña visible.
  - Cada decisión resuelve todos los reportes pendientes de la reseña.
  - Lector y librería → `403`.
- [ ] T089 [P] [US8] Escribe `backend/tests/integration/adminPanels.test.js` (`GET /admin/reviewStats` con su orden y sus filtros) y `backend/tests/integration/auditLogs.test.js` (T118 de V1: orden, filtro `entity_type`, `user: null` en las acciones del sistema, ningún `password_hash`, `token_version` ni `comment` eliminado en las entradas generadas por las pruebas de los módulos anteriores, y que `PUT`, `PATCH` y `DELETE /auditLogs/:id` dan `404`).
- [ ] T090 [P] [US8] Escribe las pruebas unitarias de `rankingsController`, `moderationController`, `adminReviewStatsController` y `auditLogsController`, y las del frontend `frontend/tests/pages/PopularPage.test.jsx`, `TopRatedPage.test.jsx`, `admin/ReportsPage.test.jsx` y `admin/AuditLogPage.test.jsx`.

### Implementación

- [x] T091 [US5] Crea `backend/src/controllers/rankingsController.js` (`popular` y `topRated`, research V2-R11 y V2-R12, usando `ENV.MIN_TOP_RATED_USERS`) y `backend/src/routes/rankingsRoutes.js`.
- [x] T092 [US7] Crea `backend/src/controllers/moderationController.js` (`moderate` con `hide`, `unhide` y `delete`, y `dismissReport`, con transacción, `recomputeBookRating`, resolución de reportes y auditoría) y añade `listReports` a `reviewReportsController.js`. Rutas: `POST /reviews/:id/moderation`, `GET /reviewReports` y `POST /reviewReports/:id/dismiss`, solo admin.
- [ ] T093 [US8] Crea `backend/src/controllers/adminReviewStatsController.js` y `backend/src/controllers/auditLogsController.js` (T123 de V1), y sus rutas en `backend/src/routes/adminRoutes.js` y `backend/src/routes/auditLogsRoutes.js`.
- [ ] T094 [P] [US8] Crea `frontend/src/services/moderationService.js`, `frontend/src/services/adminStatsService.js` y `frontend/src/services/auditLogsService.js`.
- [x] T095 [US5] Crea `frontend/src/pages/PopularPage.jsx` y `frontend/src/pages/TopRatedPage.jsx` (con el número de favoritos o el promedio y los usuarios, y sus estados vacíos), y conecta las secciones de `HomePage.jsx` a `rankingsService`. Registra `/rankings/popular` y `/rankings/top`.
- [ ] T096 [US8] Crea `frontend/src/pages/admin/AdminDashboardPage.jsx` (solicitudes y reportes pendientes, y accesos), `ReportsPage.jsx` (reseña, motivo y acciones con confirmación), `ReviewStatsPage.jsx` (filas desplegables con los comentarios), `AdminPopularPage.jsx` y `AuditLogPage.jsx` (T126 de V1). Registra `/admin`, `/admin/reports`, `/admin/reviews`, `/admin/popular` y `/admin/audit` y el enlace «Administración».

**Checkpoint (fin de M6)**: las 8 historias funcionan; informe del módulo.

---

## Phase 9: M7. Integración, rendimiento y cierre

- [ ] T097 [P] Completa `backend/tests/integration/authorization.test.js`: ningún `it.todo` pendiente y la tabla de todas las rutas de V2 en verde.
- [ ] T098 [P] Escribe `backend/tests/integration/performance.test.js` (T129 de V1, adaptada):
  - Con 10 000 libros, 500 librerías, 200 lectores, 5 000 reservas y 20 000 reseñas, `explain('executionStats')` sin `COLLSCAN` en `GET /books` con cada filtro y combinados, en la ficha, en los rankings, en `GET /reservations/mine`, en `GET /myStore/reservations` y en `GET /auditLogs`.
  - Mediana por debajo de 200 ms en 10 peticiones.
  - Si una operación de administración poco frecuente lo supera, se anota en `plan.md` § Complexity Tracking.
- [ ] T099 [P] Crea `scripts/checkLicenses.js` y el script `licenses` en `package.json` (T006 de V1), y ejecútalo.
- [ ] T100 Ejecuta `npm run lint` y `npm test` y comprueba el 70 % de cobertura (backend: `controllers`, `services`, `middlewares`, `utils` y `jobs`; añade `jobs` a `backend/vitest.config.js`) y que ningún archivo pasa de 300 líneas.
- [ ] T101 Revisa la accesibilidad y el responsive de **todas** las pantallas nuevas a 360 px, 768 px y en escritorio: etiquetas, foco, diálogos y estados que no dependen solo del color. Las correcciones se proponen aparte.
- [ ] T102 Con autorización, recorre los 12 escenarios de [quickstart.md](./quickstart.md) en la base aislada y anota los resultados en `specs/002-bookia-v2/checklists/validation.md`.
- [ ] T103 Actualiza la documentación: `README.md` (V2, variables, roles y migración), `CLAUDE.md` (estado del proyecto) y el estado de este `tasks.md`. Prepara el informe final con los requisitos cumplidos, las pruebas ejecutadas y los resultados, y las limitaciones.

---

## Dependencies & Execution Order

| Fase | Depende de | Notas |
|---|---|---|
| Phase 1 y Phase 2 | — | Bloquean todo. |
| M1 (Phase 3) | Phase 2 | |
| M2 (Phase 4) | M1 | La migración solo se ejecuta en memoria. |
| M3 (Phase 5) | M2 | Usa los campos de `Store` y `StoreBook` creados en M2. |
| M4 (Phase 6) | M3 | Conecta las notificaciones de M3 y añade la suspensión. |
| M5 (Phase 7) | M2 (y M4 para el perfil completo) | Se puede adelantar en paralelo a M4 si se aprueba. |
| M6 (Phase 8) | M3, M4 y M5 | |
| M7 (Phase 9) | Todos | |

**Dentro de cada fase**: pruebas → modelos → servicios → validadores y controladores → rutas → servicios del frontend → hooks y componentes → páginas y rutas de la SPA.

## Parallel Example: M4

```text
Task: "T055 Reservas del lector en backend/tests/integration/reservations.reader.test.js"
Task: "T056 Reservas de la librería en backend/tests/integration/reservations.store.test.js"
Task: "T057 Concurrencia en backend/tests/integration/reservations.concurrency.test.js"
Task: "T058 Transiciones y job en backend/tests/unit/"
Task: "T062 Modelos Reservation y Notification"   # en paralelo con las pruebas
```

## Implementation Strategy

1. Las fases 1 y 2, y M1: base segura y lectores.
2. M2: catálogo de V2 (primera entrega que se puede enseñar al público).
3. M3 y M4: librerías y reservas (el valor central de V2).
4. M5 y M6: comunidad, rankings y moderación.
5. M7: puertas de calidad de la constitución, validación manual e informe final.

Cada módulo termina con su informe y tu aprobación antes de empezar el siguiente.

## Notes

- Los datos de Atlas **no** se tocan en ninguna tarea sin una autorización específica. Las pruebas usan siempre `MongoMemoryReplSet`.
- Las restricciones entre comillas vienen literalmente de `data-model.md`; no se relajan al implementar.
- El `tasks.md` de V1 queda como histórico. Sus tareas pendientes (T006, T034, T040, T055, T068, T079 a T129) se han incorporado aquí donde aplican a V2.
