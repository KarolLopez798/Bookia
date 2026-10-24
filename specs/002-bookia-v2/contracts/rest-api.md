# Contrato: API REST de Bookia V2

**Feature**: `002-bookia-v2` | **Base**: `/api` | **Formato**: JSON (UTF-8)

Las convenciones de [V1](../../001-book-catalog-stores/contracts/rest-api.md#convenciones) se mantienen: rutas en `camelCase`, campos en `snake_case`, importes en `*_cents`, paginación `{items, page, limit, total, total_pages}` y errores `{"error": {code, message, details?}}`.

**Acceso**:

| Valor | Quién | Middlewares de la ruta |
|---|---|---|
| `público` | Cualquiera, con o sin sesión | — |
| `lector` | Rol `user` | `authenticate` + `requireRole('user')` |
| `cuenta` | Cualquier rol con sesión | `authenticate` + `requireRole('user', 'store', 'admin')` |
| `librería` | Rol `store` | `authenticate` + `requireRole('store')` + `loadOwnStore`; en escrituras, también `requireActiveStore` (marcado **activa**) |
| `admin` | Rol `admin` | `authenticate` + `requireRole('admin')` |

**Códigos nuevos**:

| HTTP | `code` | Cuándo |
|---|---|---|
| 403 | `NO_STORE` | La cuenta de librería no tiene establecimiento. |
| 403 | `STORE_SUSPENDED` | La librería está suspendida y la operación no está permitida. |
| 409 | `POSSIBLE_DUPLICATES` | Hay candidatos sin ISBN y falta `confirm_distinct`; `details.candidates`. |
| 409 | `APPLICATION_PENDING` | El lector ya tiene una solicitud pendiente. |
| 409 | `ALREADY_REPORTED` | El usuario ya reportó esa reseña. |
| 409 | `STORE_HAS_OWNER` | Se intenta asignar un propietario a una tienda que ya lo tiene. |
| 400 | `INVALID_PASSWORD` | La contraseña actual no coincide al cambiarla; `details` en `current_password`. Es `400` y no `401` porque el cliente trata cualquier `401` como sesión caducada (`frontend/src/services/apiClient.js`). |

Los de V1 siguen vigentes: `OUT_OF_STOCK`, `RESERVATION_LIMIT`, `DUPLICATE_RESERVATION`, `INVALID_TRANSITION`, `STOCK_BELOW_RESERVED`, `HAS_ACTIVE_RESERVATIONS`, `ISBN_TAKEN`…

---

## Configuración

| Método y ruta | Acceso | Respuesta |
|---|---|---|
| `GET /config` | público | `{"currency", "max_active_reservations", "pending_ttl_days", "pickup_window": {"min": 1, "max": 14, "default": 3}, "report_reasons": [{"code", "label"}], "min_top_rated_users": 5, "notification_poll_ms": 60000, "cover_hosts": ["covers.openlibrary.org"]}` (`notification_poll_ms`: decisión de M4, V2-R18; `cover_hosts`: T108, V2-R19) |
| `GET /genres` | público | Sin cambios: son las categorías. |

## Autenticación y perfil (M1)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `POST /auth/register` | público | `{"name", "email", "password"}` (estricto: un `role` se rechaza con `400`) | `201` + cookie + `UserMe`. `409 EMAIL_TAKEN`. |
| `POST /auth/login` | público | `{"email", "password"}` | `200` + cookie + `UserMe`. `401 INVALID_CREDENTIALS` (también si está bloqueada o desactivada). |
| `POST /auth/logout` | público | — | `204`. |
| `GET /auth/me` | cuenta | — | `UserMe` = `{"id", "name", "email", "role": "user"\|"store"\|"admin", "store": {"id", "name", "status"} \| null}` |
| `PATCH /me` | cuenta | `{"name"}` | `200 UserMe` (actualiza `author_name` en sus reseñas). |
| `POST /me/password` | cuenta | `{"current_password", "new_password"}` | `204` + cookie nueva. `400 INVALID_PASSWORD`. Invalida las demás sesiones. Auditado. |

## Catálogo (M2)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /books` | público | `q?`, `genre?`, `author_id?`, `available?` (`true`), `min_price?`, `max_price?` (centavos), `sort?` (`title` por defecto, o `newest`), `page?`, `limit?` | Página de `BookSummary` |
| `GET /books/:id` | público | — | `BookDetail`. `404`. |
| `GET /books/duplicates` | librería, admin | `isbn?`, `title`, `author_names?` (lista separada por comas) | `{"candidates": [{"match": "isbn"\|"exact"\|"similar", "book": BookSummary}]}` |
| `POST /books` | librería **activa**, admin | `BookInput` + `confirm_distinct?` | `201 BookDetail`. `409 ISBN_TAKEN` (con `details.existing_book_id`) o `409 POSSIBLE_DUPLICATES`. Auditado. |
| `PATCH /books/:id` | admin | `BookInput` parcial | `200 BookDetail`. Auditado. |
| `GET /books/:id/deletionImpact` | admin | — | `{"stores", "active_reservations", "favorites", "reviews"}` |
| `DELETE /books/:id` | admin | — | `204`. Cascada de V2-R15. Auditado. |

**Formas de los datos**:

- `BookSummary` = `{"id", "title", "authors", "isbn" | null, "genre", "cover_url" | null, "price_cents" | null, "min_price_cents" | null, "available_offers", "is_available", "rating_avg" | null, "rating_users", "favorites_count", "is_favorite"?}`.
  - `is_favorite` solo aparece con sesión de lector.
  - `price_cents` es el precio de referencia, opcional (FR-018); no es precio de venta y la interfaz pública no lo muestra. Lo usan la tabla y el formulario de administración (añadido en M2).
- `BookInput` = `{"title", "author_ids", "genre_id", "isbn"?, "cover_url"?, "description"?, "publisher_id"?, "publication_year"?, "price_cents"?}`. En `PATCH`, `null` quita los opcionales.
- `BookDetail` = `BookSummary` + `{"description", "publisher", "publication_year", "reviews_count", "offers": [Offer]}`.
- `Offer` = `{"store_id", "store_name", "address", "opening_hours", "phone", "price_cents", "available", "is_sold_out", "local_description", "edition_notes", "item_condition", "can_reserve"}`. Solo incluye librerías activas.

## Rankings (M6)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /rankings/popular` | público | `page?`, `limit?` | Página de `BookSummary` con `favorites_count > 0`, ordenada por favoritos y título |
| `GET /rankings/topRated` | público | `page?`, `limit?` | Página de `BookSummary` con `rating_users ≥ 5`, ordenada por promedio, usuarios y título |

## Solicitudes de librería (M3)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `POST /storeApplications` | lector | `{"store_name", "address", "opening_hours", "phone", "message"?}` | `201 StoreApplication`. `409 APPLICATION_PENDING`. |
| `GET /storeApplications/mine` | lector, librería | — | `[StoreApplication]`, de la más reciente a la más antigua |
| `GET /storeApplications` | admin | `status?`, `page?`, `limit?` | Página de `StoreApplication` con `user: {id, name, email}` |
| `POST /storeApplications/:id/approve` | admin | — | `200 StoreApplication` (con `store_id`). `409 INVALID_TRANSITION`. Auditado y notificado. |
| `POST /storeApplications/:id/reject` | admin | `{"reason"}` | `200`. Auditado y notificado. |

## Mi librería (M3 y M4)

`:bookId` identifica siempre un libro **del inventario de la librería de la sesión**.

Topes (T109 y T110): `stock` de 0 a 50 y precios de 0 a 1 000 000 centavos. Los mismos topes de precio valen para `price_cents` en `POST /books` y `PATCH /books/:id`, y `cover_url` debe usar un dominio de `COVER_HOSTS` (T108). Si una librería propone en `POST /books` un `price_cents` de más de $3,000.00, el libro se crea sin precio de referencia y la respuesta incluye `pending_price_cents` (T111).

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /myStore` | librería | — | `MyStore` = `{"id", "name", "address", "opening_hours", "phone", "status", "suspension_reason", "pickup_window_days"}` |
| `PATCH /myStore` | librería **activa** | `{"opening_hours"?, "phone"?, "pickup_window_days"?}` | `200 MyStore`. Auditado. |
| `GET /myStore/books` | librería | `q?`, `page?`, `limit?` | Página de `StoreBookItem` (con los campos locales, `is_listed` y `pending_price_cents`) |
| `POST /myStore/books` | librería **activa** | `{"book_id", "stock", "store_price_cents", "local_description"?, "edition_notes"?, "item_condition"?}` | `201`. `409 ALREADY_ASSOCIATED`. Auditado. Un precio de más de $3,000.00 deja la oferta sin publicar (`is_listed: false`) hasta la revisión (T111). |
| `PATCH /myStore/books/:bookId` | librería **activa** | Los mismos campos, parciales | `200`. `409 STOCK_BELOW_RESERVED`. Auditado. Una subida por encima de $3,000.00 queda en `pending_price_cents` (T111). |
| `DELETE /myStore/books/:bookId` | librería **activa** | — | `204`. `409 HAS_ACTIVE_RESERVATIONS`. Auditado. |
| `GET /myStore/reservations` | librería | `status?`, `page?`, `limit?` | Página de `Reservation` con `reader: {name}` (sin correo) |
| `POST /myStore/reservations/:id/accept` | librería **activa** | — | `200`. `409 OUT_OF_STOCK` o `INVALID_TRANSITION`. |
| `POST /myStore/reservations/:id/reject` | librería **activa** (D7, V2-R18) | `{"note"?}` | `200`. |
| `POST /myStore/reservations/:id/cancel` | librería **activa** (D7, V2-R18) | `{"note"}` (obligatorio) | `200` (solo si está aceptada). |
| `POST /myStore/reservations/:id/pickup` | librería (también suspendida) | — | `200`. |

## Reservas del lector (M4)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `POST /reservations` | lector | `{"book_id", "store_id"}` | `201 Reservation` (`pending`). `404` si la librería no tiene el libro o no está activa. `409 OUT_OF_STOCK` si no hay unidades disponibles (no se retiene nada). `409 RESERVATION_LIMIT` o `DUPLICATE_RESERVATION`. |
| `GET /reservations/mine` | lector | `status?`, `page?`, `limit?` | Página de `Reservation` |
| `POST /reservations/:id/cancel` | lector (solo las suyas; si no, `404`) | — | `200`. `409 INVALID_TRANSITION`. |

`Reservation` = `{"id", "book": {"id", "title"}, "store": {"id", "name", "address"}, "price_cents", "status", "created_at", "accepted_at", "pickup_deadline", "expires_at", "closed_at", "close_reason", "close_note"}`

## Notificaciones (M4)

| Método y ruta | Acceso | Respuesta |
|---|---|---|
| `GET /notifications` | cuenta | Página de `{"id", "type", "message", "link", "read_at", "created_at"}` |
| `GET /notifications/unreadCount` | cuenta | `{"count"}` |
| `POST /notifications/:id/read` | cuenta (solo las suyas) | `204` |
| `POST /notifications/readAll` | cuenta | `204` |

## Administración de librerías (M3 y M4)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /stores` | admin | `status?`, `owner?` (`none`), `page?`, `limit?` | Página de `AdminStore` = `MyStore` + `{"owner": {"id", "name", "email"} \| null, "books": n}` |
| `GET /stores/:id` | admin | — | `AdminStore` |
| `POST /stores/:id/suspend` | admin | `{"reason"}` | `200`. Efectos de V2-R14. Auditado. |
| `POST /stores/:id/activate` | admin | — | `200`. Auditado. |
| `POST /stores/:id/assignOwner` | admin | `{"user_id"}` | `200`. `409 STORE_HAS_OWNER`. `400` en `user_id` si el lector no tiene una solicitud pendiente; esa solicitud pasa a aprobada con esta tienda y el lector recibe el aviso (T112). Auditado. |
| `GET /stores/:id/deletionImpact` | admin | — | `{"books", "active_reservations", "pending_reservations"}` (`pending_reservations`, las que rechazaría una suspensión: decisión de M4, V2-R18) |
| `DELETE /stores/:id` | admin | — | `204`. Cascada de V2-R15. Auditado. |

En V2 desaparecen de `/stores` las rutas de V1 para crear y editar tiendas y gestionar inventario: las tiendas se crean al aprobar una solicitud y su inventario lo gestiona la propia librería.

## Revisión de precios (fase 7b, T111)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /priceReviews` | admin | `status?` (`pending`, `approved` o `rejected`), `page?`, `limit?` | Página de `PriceReview`; las pendientes, de la más antigua a la más reciente |
| `POST /priceReviews/:id/approve` | admin | — | `200 PriceReview`. Publica el precio. `409 REVIEW_DECIDED` o `REVIEW_TARGET_GONE`. Auditado y con aviso. |
| `POST /priceReviews/:id/reject` | admin | `{"reason"}` (1 a 200 caracteres) | `200 PriceReview`. `409 REVIEW_DECIDED` o `REVIEW_TARGET_GONE`. Auditado y con un aviso que incluye el motivo. |

`PriceReview` = `{"id", "kind", "status", "store": {"id", "name"} \| null, "book": {"id", "title"} \| null, "requested_price_cents", "previous_price_cents", "rejection_reason", "decided_at", "created_at"}`

## Favoritos (M5)

| Método y ruta | Acceso | Respuesta |
|---|---|---|
| `GET /favorites` | lector | Página de `BookSummary` |
| `PUT /favorites/:bookId` | lector | `204` (idempotente). `404`. |
| `DELETE /favorites/:bookId` | lector | `204` (idempotente) |

## Reseñas y reportes (M5 y M6)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /books/:id/reviews` | público | `page?`, `limit?` | Página de `Review` visibles, de la más reciente a la más antigua, con `is_current` (si cuenta para el promedio) |
| `POST /books/:id/reviews` | lector | `{"rating", "comment"}` | `201 Review`. Recalcula la calificación. |
| `GET /reviews/mine` | lector | `page?`, `limit?` | Página de sus `Review` (`visible` y `hidden`) |
| `PATCH /reviews/:id` | lector autor (si no, `404`) | `{"rating"?, "comment"?}` | `200`. Recalcula. |
| `DELETE /reviews/:id` | lector autor | — | `204` (borrado lógico). Recalcula. |
| `POST /reviews/:id/reports` | lector (no autor) | `{"reason", "description"?}` | `201`. `409 ALREADY_REPORTED`. |
| `GET /reviewReports` | admin | `status?` (`pending` por defecto, o `resolved`), `page?` | Página de `{"id", "reason", "description", "status", "resolution", "resolution_note", "resolved_at", "reporter": {name}, "created_at", "review": Review + {"status", "book": {id, title}}}`. Una reseña borrada por su autor llega con `comment: null` (V2-R20). |
| `POST /reviews/:id/moderation` | admin | `{"action": "hide"\|"unhide"\|"delete", "note"?}` | `200 Review` con `status` y `book`, o `204` si se elimina (con todos sus reportes). Resuelve los reportes pendientes. `409 INVALID_TRANSITION`. Auditado. |
| `POST /reviewReports/:id/dismiss` | admin | `{"note"?}` | `200` con el reporte resuelto. Solo cierra ese reporte. `409 REPORT_RESOLVED`. Auditado. |

`Review` = `{"id", "book_id", "author": {"id", "name"}, "rating", "comment", "created_at", "edited_at", "is_current"}`

## Paneles y registro (M6)

| Método y ruta | Acceso | Entrada | Respuesta |
|---|---|---|---|
| `GET /admin/reviewStats` | admin | `q?`, `sort?` (`reviews` por defecto, `rating` o `title`), `page?` | Página de `{"book": BookSummary, "rating_avg", "rating_users", "reviews_count"}`, solo de los libros con reseñas visibles. Los comentarios se consultan con `GET /books/:id/reviews`. |
| `GET /auditLogs` | admin | `entity_type?` (`400` si no es un tipo del modelo), `page?`, `limit?` | Página de `{"id", "action", "entity_type", "entity_id", "entity_label", "user": {"id", "name"} \| null, "created_at", "before", "after"}` |

La sección Populares del panel usa `GET /rankings/popular`, que ya incluye `favorites_count`.
