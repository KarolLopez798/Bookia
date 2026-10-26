# Data Model: Bookia V2

**Feature**: `002-bookia-v2` | **Fecha**: 2026-10-22 | **Plan**: [plan.md](./plan.md)

Este documento parte del [modelo de V1](../001-book-catalog-stores/data-model.md) y solo describe lo que **cambia** o lo que es **nuevo**. Las convenciones no cambian:

- Campos en `snake_case`.
- `timestamps` con `created_at` y `updated_at`.
- Importes en centavos enteros.
- Relaciones por `ObjectId`.
- Serialización `toJSON` sin campos internos.

```text
User 1──0..1 Store (owner)          User 1──* StoreApplication *──0..1 User (admin que decide)
User 1──* Reservation *──1 Store    Reservation *──1 Book
Store 1──* StoreBook *──1 Book      Book *──1 Genre (categoría) · *──* Author · *──0..1 Publisher
User 1──* Favorite *──1 Book        User 1──* Review *──1 Book      Review 1──* ReviewReport *──1 User
User 1──* Notification              AuditLog ··· referencia blanda a cualquier entidad
```

## User (`users`): cambios

| Campo | Cambio |
|---|---|
| `role` | El enum pasa a `user` (lector), `store` o `admin`; por defecto `user`. El registro siempre crea `user` (FR-001). |
| `token_version` | **Nuevo**. Entero ≥ 0, 0 por defecto. Viaja en el JWT como `ver` (V2-R2). Se incrementa al cambiar la contraseña. |
| `failed_login_count`, `locked_until` | Ya existían y ahora se usan (V2-R3). |
| `active_reservations` | Cuenta las reservas `pending` y `accepted`; invariante `0 ≤ n ≤ MAX_ACTIVE_RESERVATIONS` (5). |

- La serialización `toJSON` también elimina `token_version`.
- `UserMe` incluye `store: {id, name, status} | null` cuando `role = store`.

## Book (`books`): cambios

| Campo | Cambio |
|---|---|
| `isbn` | **Opcional**. Si no hay ISBN, el campo no existe en el documento. Si existe, debe ser válido y es único mediante un índice parcial (V2-R4). |
| `price_cents` | **Opcional** (precio de referencia, FR-018). No se muestra como precio de venta. |
| `cover_url` | **Nuevo**. Opcional; `https://…`, como mucho 500 caracteres. |
| `created_by_store_id` | **Nuevo**. `ObjectId → Store`, o `null` si lo creó el administrador o es de V1. Solo informativo. |
| `offer_prices` | **Nuevo**, derivado. `[Number]`: precios efectivos de las ofertas de librerías activas (V2-R6). |
| `available_offers` | **Nuevo**, derivado. Entero ≥ 0: ofertas de librerías activas con unidades disponibles. |
| `min_price_cents` | **Nuevo**, derivado. Entero, o `null` si no hay ofertas activas. |
| `favorites_count` | **Nuevo**, derivado. Entero ≥ 0 (V2-R11). |
| `rating_avg` | **Nuevo**, derivado. Número entre 1 y 5, o `null` (V2-R10). |
| `rating_users` | **Nuevo**, derivado. Entero ≥ 0: usuarios distintos que cuentan para el promedio. |
| `reviews_count` | **Nuevo**, derivado. Entero ≥ 0: reseñas visibles. |

- **Índices** (se mantienen los de V1, salvo `isbn_1`):
  - `{isbn: 1}` único con `partialFilterExpression: {isbn: {$type: 'string'}}`.
  - `{created_at: -1, _id: -1}`, para Novedades.
  - `{title_search: 1, _id: 1}` (sustituye a `{title_search: 1}`), para el orden por título.
  - `{offer_prices: 1}`, multiclave, para el rango de precios.
  - `{available_offers: 1, title_search: 1}`.
  - `{favorites_count: -1, title_search: 1, _id: 1}`.
  - `{rating_avg: -1, rating_users: -1, title_search: 1, _id: 1}` y `{rating_users: 1}`, para el recuento de Mejor calificados.
  - `{reviews_count: -1, title_search: 1, _id: 1}`, para la sección Reseñas del panel (M6, V2-R20).
  - Los índices de orden terminan en `_id` porque los listados desempatan por `_id`: sin él, la prueba de rendimiento de T098 detectó `COLLSCAN` (V2-R21).
- Los campos derivados no se aceptan en ninguna entrada de la API: los escriben solo los servicios.

## Store (`stores`): cambios

| Campo | Cambio |
|---|---|
| `owner_user_id` | **Nuevo**. `ObjectId → User`, o `null` en las tiendas de V1 sin propietario. Es único si no es `null` (índice parcial `{owner_user_id: {$type: 'objectId'}}`). |
| `status` | **Nuevo**. `active` o `suspended`; por defecto `active`. |
| `suspended_at`, `suspension_reason` | **Nuevos**. Date o `null`; String de hasta 500 caracteres, o `null`. |
| `pickup_window_days` | **Nuevo**. Entero de 1 a 14, 3 por defecto (FR-023). |

- **Índices**: `{name: 1}` (ya existía), el parcial de `owner_user_id`, `{status: 1, name: 1}` y `owner_user_id_lookup` (`{owner_user_id: 1}`, no único): una igualdad sobre `owner_user_id` no activa el índice parcial (T098, V2-R21).

## StoreBook (`store_books`): cambios

| Campo | Cambio |
|---|---|
| `store_price_cents` | Pasa a ser **obligatorio** (≥ 0, entero). La migración rellena los `null` con `Book.price_cents`. |
| `local_description` | **Nuevo**. Opcional, hasta 2000 caracteres. |
| `edition_notes` | **Nuevo**. Opcional, hasta 300 caracteres (por ejemplo, «Tapa dura, 2019»). |
| `item_condition` | **Nuevo**. Enum `new` o `used`; por defecto `new`. |
| `reserved_count` | Ahora cuenta **solo las reservas aceptadas** (V2-R7). Invariante `0 ≤ reserved_count ≤ stock`. |
| `stock` | Como mucho **50** unidades (T109, V2-R19). |
| `is_listed` | **Nuevo** (T111). Boolean, por defecto `true`; `false` mientras una oferta nueva espera la revisión de su precio. Las ofertas anteriores no lo tienen y cuentan como publicadas. |
| `pending_price_cents` | **Nuevo** (T111). Entero o `null`: el precio que espera la revisión; mientras tanto se publica `store_price_cents`. |

- `available = stock − reserved_count` y `effective_price_cents = store_price_cents`.
- Ningún precio supera $10,000.00 (1 000 000 centavos), ni `store_price_cents` ni `Book.price_cents` (T110).
- La ficha pública, los resúmenes de ofertas y las reservas solo usan las ofertas con `is_listed ≠ false` (T111).
- Cualquier cambio llama a `refreshBookOffers(book_id)` en la misma transacción.
- La edición de `stock` usa una actualización condicional `{reserved_count: {$lte: nuevoStock}}`, lo que corrige la deuda número 2 de la auditoría.

## StoreApplication (`store_applications`): nueva

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id` | ObjectId → User | Obligatorio. |
| `store_name` | String | 1–150. |
| `address` | String | 1–300. |
| `opening_hours` | String | 1–300. |
| `phone` | String | Obligatorio, con el patrón de V1. |
| `message` | String | Opcional, hasta 1000 caracteres (presentación de la librería). |
| `status` | enum | `pending`, `approved` o `rejected`. |
| `rejection_reason` | String \| null | Obligatorio al rechazar, 1–500. |
| `decided_by` | ObjectId → User \| null | El administrador que decide. |
| `decided_at` | Date \| null | |
| `store_id` | ObjectId → Store \| null | La tienda creada al aprobar. |

- **Índices**: `{user_id: 1}` único y parcial con `{status: 'pending'}`; `{status: 1, created_at: -1}`.
- **Transiciones**: de `pending` a `approved` o a `rejected`, una sola vez; las dos son finales. Tras un rechazo, el lector puede enviar una solicitud nueva.

## Reservation (`reservations`): nueva

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id`, `book_id`, `store_id` | ObjectId | Obligatorios. |
| `book_title`, `store_name`, `store_address` | String | Copias tomadas al solicitar. |
| `price_cents` | Number | Precio de la librería al solicitar. |
| `status` | enum | `pending`, `accepted`, `rejected`, `cancelled`, `picked_up` o `expired`. |
| `is_active` | Boolean | `true` si `status ∈ {pending, accepted}`. |
| `expires_at` | Date \| null | Ver V2-R8; `null` en los estados finales. |
| `accepted_at`, `pickup_deadline`, `closed_at` | Date \| null | `pickup_deadline` coincide con `expires_at` mientras la reserva está aceptada y se conserva después. |
| `close_reason` | enum \| null | `user_cancelled`, `store_cancelled`, `store_rejected`, `store_suspended`, `pending_expired`, `pickup_expired`, `book_removed`, `store_removed` o `picked_up`. (V2 no desactiva cuentas desde la aplicación; ver spec FR-005.) |
| `close_note` | String \| null | Texto de la librería: obligatorio al cancelar una aceptada, opcional al rechazar; 1–500. |
| `closed_by` | ObjectId → User \| null | `null` si lo cierra el sistema. |

- **Índices**:
  - `{user_id: 1, book_id: 1, store_id: 1}` único y parcial con `{is_active: true}`.
  - `{user_id: 1, created_at: -1}`.
  - `{store_id: 1, status: 1, created_at: -1}`.
  - `{is_active: 1, expires_at: 1}`.
  - `{book_id: 1, is_active: 1}`.

### Transiciones (FR-028 a FR-032)

```text
             accept (librería activa; retiene 1)          pickup (librería, aunque esté suspendida)
pending ─────────────────────────────────────▶ accepted ─────────────────────────────────▶ picked_up
   │ reject (librería) / suspensión ──▶ rejected     │ cancel (lector, o librería con motivo) ──▶ cancelled
   │ cancel (lector) ──▶ cancelled                   │ vence pickup_deadline (sistema) ──▶ expired
   │ 7 días sin respuesta (sistema) ──▶ expired      │
```

| Transición | Quién | Efectos |
|---|---|---|
| (nueva) → `pending` | Lector; librería activa con el libro en inventario y `available ≥ 1` (si no, `409 OUT_OF_STOCK`) | `active_reservations +1` (condicional); avisa a la librería |
| `pending` → `accepted` | Librería activa propietaria | `reserved_count +1` condicional (si falla, `409 OUT_OF_STOCK` y se revierte todo); `pickup_deadline`; `refreshBookOffers`; avisa al lector; auditado |
| `pending` → `rejected` | Librería propietaria o suspensión | `active_reservations −1`; avisa al lector; auditado |
| `pending` → `cancelled` | Lector titular | `active_reservations −1`; avisa a la librería |
| `pending` → `expired` | Sistema | `active_reservations −1`; avisa al lector y a la librería; auditado |
| `accepted` → `picked_up` | Librería propietaria | `stock −1` y `reserved_count −1`; `active_reservations −1`; `refreshBookOffers`; auditado |
| `accepted` → `cancelled` | Lector titular, o librería con `close_note` | `reserved_count −1`; `active_reservations −1`; `refreshBookOffers`; avisa a la otra parte; auditado si es la librería |
| `accepted` → `expired` | Sistema | Igual que la cancelación; avisa al lector y a la librería; auditado |

Cada transición es una actualización condicional sobre el `status` de origen. Las demás transiciones responden `409 INVALID_TRANSITION`.

## PriceReview (`price_reviews`): nueva (T111, V2-R19)

| Campo | Tipo | Reglas |
|---|---|---|
| `kind` | enum | `offer` (precio de una oferta) o `reference` (precio de referencia de un libro propuesto). |
| `store_id` | ObjectId → Store | Obligatorio: la librería que pide el precio. |
| `book_id` | ObjectId → Book | Obligatorio. |
| `requested_by` | ObjectId → User | La cuenta que lo pidió. |
| `requested_price_cents` | Integer | Obligatorio; por encima de 300 000 y hasta 1 000 000. |
| `previous_price_cents` | Integer \| null | Precio publicado al pedirlo; `null` en un alta o en un precio de referencia. |
| `status` | enum | `pending` → `approved` \| `rejected`, una sola vez. |
| `rejection_reason` | String \| null | De 1 a 200 caracteres; obligatorio al rechazar. |
| `decided_by`, `decided_at` | ObjectId, Date | |

- **Índices**: único parcial `{kind: 1, store_id: 1, book_id: 1}` con `status: 'pending'`, `{status: 1, created_at: -1}`, `{book_id: 1}` y `{store_id: 1}`.

## Notification (`notifications`): nueva

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id` | ObjectId → User | Obligatorio. |
| `type` | enum | `reservation_requested`, `reservation_accepted`, `reservation_rejected`, `reservation_cancelled`, `reservation_expired`, `reservation_picked_up`, `application_approved`, `application_rejected`, `store_suspended` (destinatario: la cuenta de la librería suspendida), `price_review_approved` o `price_review_rejected` (destinatario: la librería que pidió el precio, T111). |
| `message` | String | Hasta 300 caracteres, en español. |
| `link` | String \| null | Ruta de la SPA (por ejemplo, `/me/reservations`). |
| `entity_type`, `entity_id` | String, ObjectId | La referencia. |
| `read_at` | Date \| null | |

- **Índices**: `{user_id: 1, created_at: -1}` y `{user_id: 1, read_at: 1}`.

## Favorite (`favorites`): nueva

Igual que el diseño de V1: `{user_id, book_id}` con un índice único `{user_id: 1, book_id: 1}` y otro `{book_id: 1}`. Cada alta o baja efectiva ajusta `Book.favorites_count` en la misma transacción (V2-R11).

## Review (`reviews`): nueva

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id`, `book_id` | ObjectId | Obligatorios. |
| `author_name` | String | Copia del nombre visible al publicar; se actualiza si el autor cambia de nombre. |
| `rating` | Number | Entero de 1 a 5. |
| `comment` | String | De 1 a 2000 caracteres, sin espacios a los lados. |
| `status` | enum | `visible`, `hidden` (moderación) o `deleted` (borrada por su autor; final). |
| `edited_at` | Date \| null | |
| `hidden_at`, `hidden_by` | Date, ObjectId \| null | |
| `created_at` | Date | Decide cuál es la reseña más reciente (D11); al editar no cambia. |

- **Índices**: `{book_id: 1, status: 1, user_id: 1, created_at: -1}`, `{book_id: 1, status: 1, created_at: -1}` (listado público) y `{user_id: 1, created_at: -1}`.
- **Visibilidad pública**: solo `visible`. El autor ve las suyas `visible` y `hidden` (marcadas como «en revisión»); las `deleted` no se muestran a nadie.
- La eliminación permanente por el administrador borra el documento y sus reportes, y deja la decisión en `audit_logs` sin `comment`.

## ReviewReport (`review_reports`): nueva

| Campo | Tipo | Reglas |
|---|---|---|
| `review_id`, `reporter_id` | ObjectId | Obligatorios; quien reporta no puede ser el autor. |
| `reason` | enum | `harassment`, `spam`, `offensive`, `false_information`, `off_topic` u `other`. |
| `description` | String \| null | Obligatorio si `reason = other`; 1–500. |
| `status` | enum | `pending` o `resolved`. |
| `resolution` | enum \| null | `hidden`, `unhidden`, `deleted` o `dismissed`. |
| `resolved_by`, `resolved_at` | ObjectId, Date \| null | |
| `resolution_note` | String \| null | **M6**: nota opcional del administrador al decidir; hasta 500 caracteres (V2-R20). |

- **Índices**: `{review_id: 1, reporter_id: 1}` único y `{status: 1, created_at: -1}`.
- Una decisión sobre una reseña resuelve **todos** sus reportes pendientes.

## AuditLog (`audit_logs`): cambios

- `entity_type` se amplía con `store_application`, `review`, `review_report` y `price_review` (T111).
- `action` se amplía con `approve`, `reject`, `suspend`, `activate`, `assign_owner`, `hide`, `unhide`, `delete_permanent`, `dismiss` y `password_change` (ver V2-R13).
- Además del filtrado de V1, nunca se guardan `token_version` ni, en `delete_permanent`, el `comment` de la reseña.
- **Índices**: `{created_at: -1, _id: -1}` y `{entity_type: 1, created_at: -1, _id: -1}`, el mismo orden que `GET /auditLogs` (T098).

### Qué se audita en V2 (además de lo de V1)

| Operación | `entity_type` | `action` |
|---|---|---|
| Aprobar o rechazar una solicitud | `store_application` | `approve` / `reject` (y `role_change` sobre `user`) |
| Creación del establecimiento al aprobar (principio VII) | `store` | `create`, en la misma transacción que `approve` |
| Suspender, activar o asignar un propietario | `store` | `suspend` / `activate` / `assign_owner` |
| Cambio de inventario por una librería | `store_book` | `create` / `update` / `delete` |
| Alta de un libro por una librería | `book` | `create` |
| Transición de reserva por una librería o por el sistema | `reservation` | `status_change` |
| Ocultar, volver a mostrar o eliminar una reseña | `review` | `hide` / `unhide` / `delete_permanent` |
| Descartar un reporte | `review_report` | `dismiss` |
| Cambio de contraseña | `user` | `password_change` (sin valores) |
| Pedir o cambiar un precio alto (T111) | `price_review` | `create` / `update` |
| Aprobar o rechazar un precio alto (T111) | `price_review` | `approve` / `reject` (y `update` o `delete` sobre `store_book`, o `update` sobre `book`) |
| Asignar una tienda a un lector con solicitud (T112) | `store_application` | `approve` (además de `assign_owner` y `role_change`) |

## Migración de V1 a V2

Script `backend/src/scripts/migrateV2.js`. Es idempotente y por defecto se ejecuta como simulación (`--dry-run`, que solo cuenta e informa); `--apply` hace los cambios. **Solo se ejecuta con autorización expresa**, primero sobre la base aislada y nunca sobre los datos de V1 sin aprobarlo.

| Paso | Cambio | Reversión |
|---|---|---|
| 1 | Eliminar el índice `isbn_1` y hacer `syncIndexes()` de todos los modelos (crea los índices nuevos) | Volver a crear `isbn_1` único **solo si** todos los libros tienen ISBN |
| 2 | `stores`: poner `status: 'active'`, `pickup_window_days: 3` y `owner_user_id: null` donde falten | `$unset` de los tres campos |
| 3 | `store_books`: los `store_price_cents: null` toman `Book.price_cents`; los campos locales toman sus valores por defecto | Se guarda en `audit_logs` (`action: update`, `user_id: null`) qué ofertas se rellenaron, para restaurar `null` |
| 4 | `books`: `favorites_count: 0`, `rating_avg: null`, `rating_users: 0`, `reviews_count: 0` y `refreshBookOffers` de cada libro | `$unset` de los derivados |
| 5 | `users`: `token_version: 0` donde falte | `$unset` |

Validación: cuentas antes y después, `explain()` de las consultas nuevas sin `COLLSCAN` y las pruebas de integración de la migración sobre `MongoMemoryReplSet`.
