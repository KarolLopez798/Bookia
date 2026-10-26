# Implementation Plan: Bookia V2: lectores, librerías, reservas, reseñas y moderación

**Branch**: `002-bookia-v2` | **Date**: 2026-10-22 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/002-bookia-v2/spec.md`

## Summary

Bookia V2 convierte el catálogo administrado de V1 en una plataforma con tres perfiles:

- **Lectores**: registro público, favoritos, reservas y reseñas.
- **Librerías**: cuenta por solicitud aprobada, con inventario, precios, ficha local y reservas propias.
- **Administradores**: aprobaciones, suspensiones, moderación, paneles y registro de acciones.

Enfoque técnico:

- **Stack**: el de V1, sin cambiar de framework ni de base de datos. API REST con Express 5 y Mongoose 8 sobre un *replica set* de MongoDB, y SPA con React 19, Vite, React Router 7 y Tailwind 4.
- **Propiedad**: la librería se resuelve siempre en el servidor a partir de la sesión, con el middleware `loadOwnStore`, y nunca a partir de un id enviado por el cliente.
- **Reservas**: una solicitud no retiene stock. La aceptación retiene una unidad con una actualización condicional `reserved_count < stock` dentro de una transacción, lo que garantiza cero sobreventas.
- **Rankings, filtros y promedios**: se apoyan en resúmenes desnormalizados en `Book` (ofertas, favoritos y calificación). Se recalculan en la misma transacción que la operación que los cambia, así que las lecturas usan índices y no agregaciones.
- **Notificaciones**: son internas, se guardan en su propia colección y la SPA las consulta periódicamente.
- **Migración**: un script idempotente con modo de simulación adapta los datos de V1 (ISBN opcional, precio por librería, estado de las tiendas y resúmenes).

El detalle está en [research.md](./research.md), que también da por válidas las decisiones R1 a R15 de V1.

## Technical Context

**Language/Version**: JavaScript (ES2023, ESM) sobre Node.js 24 LTS (24.21.0 instalado); JSX en el frontend.

**Primary Dependencies**:

- **Backend**: Express 5.3, Mongoose 8.24, zod 4, jsonwebtoken, bcrypt, cookie-parser, helmet, express-rate-limit, cors y dotenv.
- **Frontend**: React 19.3, React Router 7.18 (modo *data*), Vite 8, Tailwind 4 y Phosphor Icons.

No se añaden dependencias nuevas.

**Storage**: MongoDB 8 en *replica set*, con las colecciones de V1 y además `store_applications`, `reservations`, `notifications`, `favorites`, `reviews` y `review_reports` ([data-model.md](./data-model.md)).

**Testing**: Vitest en los dos lados, con un umbral de cobertura del 70 %.

- **Backend**: Supertest y `MongoMemoryReplSet`.
- **Frontend**: React Testing Library y jsdom.

**Target Platform**: Node 24 para la API; navegadores *evergreen* de escritorio, tableta y móvil (desde 360 px).

**Project Type**: aplicación web (API REST + SPA), monorepo con workspaces de npm.

**Performance Goals**:

- Endpoints por debajo de 200 ms en condiciones normales (principio IV).
- Búsquedas y filtros por debajo de 1 s percibido con 10 000 libros y 500 librerías (SC-002).

**Constraints**:

- Cero sobreventas (SC-005).
- Vencimiento automático de reservas en menos de 5 minutos (SC-006).
- Consistencia total de los resúmenes (SC-007).
- Aislamiento total entre librerías (SC-004).
- Ningún archivo de más de 300 líneas, sin estilos en línea y sin dependencias nuevas.
- No tocar datos de Atlas sin autorización expresa.

**Scale/Scope**:

- Datos: unos 10 000 libros, 500 librerías y miles de lectores.
- Interfaz: 8 historias, unas 30 pantallas y unos 60 endpoints.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cómo se cumple | Estado |
|---|---|---|
| I. Stack definido | Las mismas versiones estables de V1; no se añaden dependencias ni características *beta* | ✅ |
| II. Seguridad | JWT en cookie `httpOnly`, `secure` y `sameSite: 'strict'` con `ver` (versión de sesión). Cada ruta protegida lleva `authenticate` y `requireRole(...)` antes del controlador; las de librería, además, `loadOwnStore` y, al escribir, `requireActiveStore`. bcrypt con al menos 10 rondas. Secretos solo en `.env`. Entradas validadas con `z.strictObject`, más `sanitizeFilter` y `escapeRegExp`. | ✅ |
| III. MongoDB + Mongoose | Todo pasa por modelos de Mongoose con validaciones; relaciones por referencias | ✅ |
| IV. Rendimiento | Índices en cada lectura frecuente ([data-model.md](./data-model.md)), resúmenes desnormalizados para rankings y filtros, y una sola conexión. Se comprueba con `explain()` en M7. | ✅ |
| V. Código y estructura | Las convenciones de V1 y las carpetas obligatorias. Servicios divididos para no pasar de 300 líneas. | ✅ (ver Complexity Tracking) |
| VI. Testing ≥ 70 % | Pruebas unitarias de cada controlador nuevo con mocks e integración de cada endpoint. Además: tabla de autorización por rol, concurrencia y consistencia de resúmenes. | ✅ |
| VII. Auditoría | `audit_logs` ampliado (nuevos `entity_type` y `action`), escrito dentro de la misma transacción y sin secretos ni textos de reseñas eliminadas | ✅ |
| Licencias | Sin dependencias nuevas; `npm run licenses` (T099) comprueba la regla de la constitución 1.0.2 | ✅ |
| Privacidad | Solo el nombre visible y el correo del lector; los datos de la tienda son públicos. El correo nunca aparece en vistas públicas. | ✅ |
| Context API, no Redux | `AuthContext` y `NotificationsContext` (contador de no leídas); el resto del estado vive en hooks | ✅ |

**Resultado antes de la fase 0**: PASA.

**Resultado después de la fase 1**: PASA. El diseño no añade violaciones nuevas; las justificaciones de V1 siguen vigentes y se amplían en Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/002-bookia-v2/
├── spec.md
├── plan.md              # Este archivo
├── research.md          # Fase 0: decisiones V2-R1 a V2-R16 (y vigencia de R1 a R15 de V1)
├── data-model.md        # Fase 1: cambios de las colecciones, índices, estados y migración
├── quickstart.md        # Fase 1: entorno aislado, migración y escenarios de validación
├── contracts/
│   ├── rest-api.md      # Fase 1: endpoints de V2 y cambios sobre V1
│   └── ui-routes.md     # Fase 1: rutas de la SPA por rol
├── checklists/
│   └── requirements.md
└── tasks.md             # Fase 2 (/speckit-tasks)
```

### Source Code (repository root)

Solo aparecen los archivos **nuevos** o los existentes que cambian de forma importante.

```text
bookia/
├── backend/src/
│   ├── config/env.js                    # + PENDING_TTL_DAYS, DEFAULT_PICKUP_DAYS, MAX_PICKUP_DAYS…
│   ├── models/
│   │   ├── User.js                      # role user|store|admin, token_version, bloqueo
│   │   ├── Book.js                      # isbn opcional, cover_url, resúmenes (offers, favorites, rating)
│   │   ├── Store.js                     # owner_user_id, status, pickup_window_days
│   │   ├── StoreBook.js                 # precio obligatorio, ficha local
│   │   ├── StoreApplication.js          # nuevo
│   │   ├── Reservation.js               # nuevo
│   │   ├── Notification.js              # nuevo
│   │   ├── Favorite.js                  # nuevo
│   │   ├── Review.js                    # nuevo
│   │   ├── ReviewReport.js              # nuevo
│   │   └── AuditLog.js                  # enums ampliados
│   ├── middlewares/
│   │   ├── loadOwnStore.js              # nuevo: req.store desde la sesión
│   │   └── requireActiveStore.js        # nuevo: 403 STORE_SUSPENDED
│   ├── services/
│   │   ├── offerStatsService.js         # refreshBookOffers(bookId, session)
│   │   ├── duplicateService.js          # findDuplicates({isbn, title, authorNames})
│   │   ├── reservationService.js        # crear y transicionar
│   │   ├── reservationTransitions.js    # tabla de transiciones y efectos
│   │   ├── notificationService.js       # notify(...) dentro de la transacción
│   │   ├── ratingService.js             # recomputeBookRating(bookId, session)
│   │   ├── favoriteService.js
│   │   ├── storeLifecycleService.js     # aprobar, suspender, activar y asignar
│   │   └── cascadeService.js            # + reservas, favoritos y reseñas
│   ├── jobs/expireReservations.js       # nuevo
│   ├── controllers/                     # profile, storeApplications, myStore, myStoreBooks,
│   │                                    # myStoreReservations, adminStores, reservations,
│   │                                    # notifications, favorites, reviews, reviewReports,
│   │                                    # moderation, rankings, adminReviewStats, auditLogs
│   ├── routes/                          # un router por recurso (contracts/rest-api.md)
│   ├── validators/                      # un esquema zod por recurso nuevo
│   └── scripts/migrateV2.js             # nuevo: --dry-run por defecto, --apply
├── backend/tests/
│   ├── integration/                     # un archivo por recurso + authorization, concurrency, consistency
│   └── unit/                            # controladores nuevos (mocks), servicios y job
└── frontend/src/
    ├── context/NotificationsContext.jsx
    ├── components/                      # RequireAuth, RequireRole, CategorySelect, PriceRangeFilter,
    │                                    # BookCover, RatingStars, ReviewList, ReviewForm, ReportDialog,
    │                                    # FavoriteButton, ReserveButton, StatusBadge, NotificationBell…
    ├── hooks/                           # useNotifications, useFavorites, useReservations, useReviews…
    ├── pages/                           # HomePage, CatalogPage, CategoriesPage, PopularPage,
    │   │                                # TopRatedPage, RegisterPage, ProfilePage, MyFavoritesPage,
    │   │                                # MyReservationsPage, MyReviewsPage, StoreApplicationPage,
    │   │                                # NotificationsPage
    │   ├── store/                       # StoreDashboardPage, StoreInventoryPage, ProposeBookPage,
    │   │                                # StoreReservationsPage, StoreSettingsPage
    │   └── admin/                       # AdminDashboardPage, ApplicationsPage, AdminStoresPage,
    │                                    # ReportsPage, ReviewStatsPage, AdminPopularPage, AuditLogPage
    └── services/                        # un servicio por recurso nuevo
```

**Structure Decision**: es el mismo monorepo de V1. Las páginas de administración de inventario de V1 (`admin/StoreInventoryPage.jsx` y `admin/StoreFormPage.jsx`) se trasladan al panel de la librería (`pages/store/`). El administrador conserva la lista de establecimientos, ahora con acciones de supervisión.

## Orden de implementación (módulos aprobados)

| Módulo | Historias / FR | Entrega |
|---|---|---|
| M1. Fundamentos, autenticación y seguridad | US1 · FR-001 a FR-008 | Registro, bloqueo, `token_version`, perfil, rol `store`, navegación por rol, `RequireAuth`/`RequireRole`, prueba de autorización por tabla de rutas |
| M2. Catálogo, navegación y búsqueda | US2 · FR-009 a FR-018 | ISBN opcional, portada, duplicados, filtros nuevos, resúmenes de ofertas, página principal (sin rankings), ficha con precios por librería, migración de catálogo |
| M3. Cuentas de librerías e inventario | US3 · FR-019 a FR-025 | Solicitudes, aprobación y rechazo, propiedad, panel de la librería, ficha local, proponer títulos, asignación de tiendas de V1 |
| M4. Reservas y notificaciones | US4 · FR-026 a FR-038 | Reservas completas, job de vencimiento, notificaciones, suspensión y reactivación |
| M5. Favoritos y reseñas | US5, US6 y la parte del lector de US7 · FR-039 a FR-045, FR-047 | Favoritos y su contador, reseñas con historial, promedio por la última reseña de cada usuario, reportes, perfil completo |
| M6. Rankings y administración | US5, US6, US7 y US8 · FR-040, FR-046, FR-048 a FR-053 | Populares y Mejor calificados (páginas y portada), moderación, panel de administración y visor del registro |
| M7. Integración y validación final | Todas · SC-001 a SC-010 | Rendimiento y `explain()`, licencias, accesibilidad y responsive, escenarios del [quickstart](./quickstart.md), documentación |

La suspensión (FR-036 a FR-038) va en M4 y no en M3 porque sus efectos dependen de las reservas. En M3 solo se añade el campo `status` y el bloqueo de escritura con `requireActiveStore`.

## Complexity Tracking

| Violation | Why Needed | Simpler Alternative Rejected Because |
|---|---|---|
| Lógica de negocio en `services/` (reservas, resúmenes, ciclo de vida de librerías y notificaciones), no solo en `controllers/` (principio V) | La usan varios controladores, el job de vencimiento y la migración, dentro de la misma transacción | Duplicarla en cada controlador repetiría código transaccional crítico y superaría las 300 líneas |
| Resúmenes desnormalizados en `Book` (`offer_prices`, `available_offers`, `favorites_count`, `rating_avg`, `rating_users`, `reviews_count`) | Filtros por precio y disponibilidad y rankings con índice (principio IV, SC-002) | Agregar en cada petición sobre `store_books`, `favorites` y `reviews` recorre colecciones enteras y no cumple los 200 ms con 10 000 libros |
| Job de vencimiento dentro del proceso de la API | SC-006 sin infraestructura adicional | Un planificador externo (cron, cola) añade servicios y dependencias al entorno local del curso |

**Rendimiento (T098, 2026-10-25)**: con 10 000 libros, 500 librerías, 200 lectores, 5 000 reservas, 20 000 reseñas y 20 000 entradas de auditoría, ninguna operación medida supera los 200 ms (medianas de 5 a 18 ms), así que no hay ninguna operación de administración que anotar aquí (V2-R21).
