# Research: Bookia V2

**Feature**: `002-bookia-v2` | **Fecha**: 2026-10-22 | **Plan**: [plan.md](./plan.md)

## Vigencia de las decisiones de V1

Las decisiones de [`001-book-catalog-stores/research.md`](../001-book-catalog-stores/research.md) siguen vigentes salvo donde se indica:

| V1 | Tema | Estado en V2 |
|---|---|---|
| R1 a R3 | Versiones, estructura y sesión | Vigentes; R3 se amplía con V2-R2 |
| R4 | Contraseñas y bloqueo | Vigente; se implementa en M1 (V2-R3) |
| R5 a R7 | Validación, búsqueda e importes | Vigentes |
| R8 | Reservas sin sobrerreserva | **Sustituida** por V2-R7 (se retiene al aceptar, no al solicitar) |
| R9 | Caducidad | **Sustituida** por V2-R8 |
| R10 | Bajas en cascada | Ampliada en V2-R15 |
| R11 | Auditoría | Ampliada en V2-R13 |
| R12 a R15 | Géneros, pruebas, estado global y licencias | Vigentes; el «género» pasa a llamarse «categoría» en la interfaz (V2-R16) |

---

## V2-R1. Roles y propiedad de la librería

- **Decision**:
  - `User.role` acepta `user` (lector), `store` y `admin`.
  - Cada `Store` tiene `owner_user_id` (único y parcial: solo si no es `null`).
  - Las rutas de la librería cuelgan de `/api/myStore` y llevan `authenticate`, `requireRole('store')` y `loadOwnStore`. Este middleware busca `Store.findOne({owner_user_id: req.user._id})` y deja el resultado en `req.store`, o responde `403 NO_STORE`.
  - Toda consulta de la librería filtra por `req.store._id`. Ningún endpoint de librería acepta un `store_id` del cliente.
  - Las escrituras (salvo confirmar recogidas) llevan además `requireActiveStore`, que responde `403 STORE_SUSPENDED`.
- **Rationale**: el aislamiento (FR-024, SC-004) no puede depender de que el cliente mande el id correcto. Resolver la tienda desde la sesión elimina toda una clase de IDOR (referencia directa insegura a objetos).
- **Alternatives considered**:
  - Rutas `/stores/:id/...` con una comprobación de propiedad: más fácil olvidar el chequeo en una ruta nueva.
  - Varias tiendas por cuenta: no lo pide la spec.

## V2-R2. Invalidar sesiones al cambiar la contraseña

- **Decision**:
  - `User.token_version` (entero, 0 por defecto) viaja en el JWT como `ver`.
  - `authenticate` rechaza los tokens cuyo `ver` no coincide.
  - Al cambiar la contraseña se hace `$inc: {token_version: 1}` y se emite una cookie nueva para la sesión actual.
  - Los tokens de V1 sin `ver` cuentan como `ver: 0`, así que las sesiones existentes siguen valiendo hasta el primer cambio de contraseña.
- **Rationale**: cumple FR-006 sin guardar sesiones en el servidor.
- **Alternatives considered**:
  - Lista negra de tokens: hay que guardarla y limpiarla.
  - Sesiones en la base de datos: cambia el modelo de autenticación de la constitución.

## V2-R3. Bloqueo por intentos fallidos

- **Decision**: la implementación es la prevista en T083 de V1.
  - Cada fallo hace `$inc: {failed_login_count: 1}` de forma atómica.
  - Al llegar a 5, se fija `locked_until = ahora + 15 min` y el contador vuelve a 0.
  - Mientras dure el bloqueo, la respuesta es el `401 INVALID_CREDENTIALS` genérico, sin comparar la contraseña.
  - Un acierto pone el contador a 0.
- **Rationale**: FR-004; las actualizaciones atómicas evitan que las peticiones simultáneas pierdan incrementos.

## V2-R4. ISBN opcional y único

- **Decision**:
  - `isbn` deja de ser obligatorio. Si no hay ISBN, el campo **no existe** en el documento (`undefined`; la API acepta `null` y lo elimina).
  - El índice `isbn_1` único se sustituye por un índice único **parcial** con `partialFilterExpression: {isbn: {$type: 'string'}}`.
  - La migración elimina el índice antiguo y crea el nuevo (ver [data-model.md § Migración](./data-model.md#migración-de-v1-a-v2)).
- **Rationale**: un índice único normal no admite varios documentos sin ISBN (todos contarían como `null`). El parcial mantiene FR-015.
- **Alternatives considered**: índice `sparse` (no excluye los `null` explícitos); un ISBN ficticio (contamina los datos).

## V2-R5. Detección de duplicados

- **Decision**: `duplicateService.findDuplicates({isbn, title, authorNames, excludeId})` devuelve hasta 10 candidatos con `match`:
  - `isbn`: el ISBN normalizado coincide. Si aparece, el alta se rechaza con `409 ISBN_TAKEN` y se devuelve `existing_book_id`.
  - `exact`: `title_search` es igual y algún autor coincide con `name_search`.
  - `similar`: el título normalizado contiene el término o el término lo contiene (búsqueda literal escapada sobre `title_search` con índice), y algún autor coincide; o el título es igual con otros autores.

  Además:
  - `GET /books/duplicates` permite consultarlo antes de enviar el formulario.
  - `POST /books` sin ISBN y con candidatos `exact` o `similar` responde `409 POSSIBLE_DUPLICATES` con la lista, salvo que el cuerpo incluya `confirm_distinct: true`.
- **Rationale**: FR-016. Nunca fusiona y obliga a decidir de forma explícita. Las comparaciones usan los campos normalizados de V1, así que no hace falta una dependencia de similitud de texto.
- **Alternatives considered**: distancia de Levenshtein o similitud trigram (sin soporte nativo en MongoDB sin Atlas Search, y con dependencias nuevas).

## V2-R6. Resúmenes de ofertas para los filtros de precio y disponibilidad

- **Decision**: `Book` guarda:
  - `offer_prices: [Number]`: precios de las ofertas de librerías **activas**, sin repetir.
  - `available_offers: Number`: ofertas de librerías activas con `stock − reserved_count > 0`.
  - `min_price_cents: Number | null`.

  `offerStatsService.refreshBookOffers(bookId, session)` los recalcula con una agregación sobre `store_books` del libro, unida a las tiendas activas. Se llama en la misma transacción cada vez que cambia una oferta, una tienda pasa a suspendida o activa, o una reserva retiene, libera o descuenta stock.

  Los filtros quedan así:
  - Disponibilidad: `available_offers > 0`.
  - Precio: `offer_prices: {$elemMatch: {$gte: min, $lte: max}}`, que expresa «al menos una oferta dentro del rango» con un índice multiclave.
- **Rationale**: FR-010 y FR-011 con índices (principio IV). Un libro tiene como mucho decenas de ofertas, así que recalcular por libro es barato.
- **Alternatives considered**:
  - Hacer `$lookup` en cada búsqueda: lento con 10 000 libros.
  - Guardar solo el mínimo y el máximo: falla cuando el rango cae entre los dos.

## V2-R7. Aceptación atómica sin sobreventa

- **Decision**:
  - **Solicitud**: crea la reserva `pending` con `is_active: true` y hace `User.active_reservations +1` de forma condicional (`< MAX_ACTIVE_RESERVATIONS`). Un índice único parcial `{user_id, book_id, store_id}` con `is_active: true` impide los duplicados. Lee `StoreBook` para comprobar que `available ≥ 1` (si no, `409 OUT_OF_STOCK`), pero **no lo modifica**.
  - **Aceptación**: en `runInTransaction`:
    1. `Reservation.findOneAndUpdate({_id, store_id: req.store._id, status: 'pending'}, {status: 'accepted', accepted_at, pickup_deadline})`. Si no encuentra nada, `409 INVALID_TRANSITION`.
    2. `StoreBook.findOneAndUpdate({store_id, book_id, $expr: {$lt: ['$reserved_count', '$stock']}}, {$inc: {reserved_count: 1}})`. Si no encuentra nada, se lanza `409 OUT_OF_STOCK` y **toda la transacción se revierte**, así que la reserva sigue pendiente.
    3. `refreshBookOffers`, la notificación y la auditoría.
  - **Concurrencia**: dos aceptaciones sobre la última unidad escriben el mismo `StoreBook`. MongoDB detecta el conflicto de escritura, una transacción aborta y `withTransaction` la reintenta. En el reintento la condición `$expr` ya no se cumple y devuelve `OUT_OF_STOCK`.
  - **Liberación** (cancelación o vencimiento de una aceptada): `StoreBook.updateOne({..., reserved_count: {$gt: 0}}, {$inc: {reserved_count: -1}})`, dentro de la transición condicional sobre `status: 'accepted'`. Si la reserva ya no está aceptada, no se libera nada, y así no hay doble liberación.
  - **Recogida**: hace `stock −1` y `reserved_count −1` en la misma actualización condicional.
- **Rationale**: cumple FR-029, FR-030 y SC-005. La V1 ya usaba el mismo patrón, solo que en el momento de la solicitud.
- **Alternatives considered**: bloqueos explícitos o colas (innecesarios con transacciones y actualizaciones condicionales).

## V2-R8. Vencimiento

- **Decision**: hay dos mecanismos, y los dos usan la misma transición condicional (idempotente).
  - **Job en el proceso** (`jobs/expireReservations.js`): cada `EXPIRATION_INTERVAL_MS` (60 s por defecto) busca `{is_active: true, expires_at: {$lte: now}}` en lotes de 100.
  - **Vencimiento al leer**: antes de listar las reservas de un lector o de una librería, y antes de cualquier transición, se vencen las que ya hayan pasado su fecha.

  El campo `expires_at` vale:
  - En `pending`: la fecha de la solicitud + `PENDING_TTL_DAYS` (7).
  - En `accepted`: la fecha de aceptación + `store.pickup_window_days` días.
- **Rationale**: SC-006 (menos de 5 minutos) sin infraestructura externa. El vencimiento al leer garantiza que nadie ve una reserva vencida como activa.

## V2-R9. Notificaciones internas

- **Decision**:
  - Colección `notifications` con `{user_id, type, message, link, entity_type, entity_id, read_at}`.
  - `notificationService.notify(userIds, payload, session)` se llama dentro de la transacción que provoca el aviso.
  - La SPA pide `GET /notifications/unreadCount` al navegar y cada 60 s mientras la pestaña está visible, y muestra una campana con el contador.
  - Endpoints para listar, marcar una como leída y marcar todas.
  - No caducan en V2.
- **Rationale**: FR-034 y FR-035 sin canales externos ni WebSockets. Con *polling*, el retraso máximo es de un minuto, que la spec acepta.
- **Alternatives considered**: Server-Sent Events o WebSockets (más complejidad y conexiones persistentes sin un requisito de tiempo real).

## V2-R10. Calificación con la última reseña de cada usuario

- **Decision**:
  - `Review.status` es `visible`, `hidden` o `deleted`; este último es el borrado lógico de su autor. Las eliminaciones del administrador borran el documento.
  - `ratingService.recomputeBookRating(bookId, session)` agrega: `$match {book_id, status: 'visible'}` → `$sort {created_at: -1}` → `$group` por `user_id` con `$first: '$rating'` → `$group` con `$avg` y `$sum: 1`.
  - Guarda en `Book` `rating_avg` (o `null`), `rating_users` y `reviews_count`, que es el número de reseñas visibles; cada reseña tiene un comentario, así que coincide con el total de comentarios.
  - Se recalcula en la misma transacción tras crear, editar la calificación, borrar, ocultar, volver a mostrar o eliminar.
  - Índice `{book_id: 1, status: 1, user_id: 1, created_at: -1}`.
- **Rationale**: FR-042, FR-045 y SC-007. Recalcular un libro es una consulta acotada y elimina la deriva de los contadores incrementales.

## V2-R11. Populares

- **Decision**:
  - `Book.favorites_count` se actualiza con `$inc` en la misma transacción que el `Favorite`. Solo se suma si el *upsert* creó el documento y solo se resta si el borrado eliminó uno, así que repetir la operación no cambia nada.
  - Populares: `{favorites_count: {$gt: 0}}` ordenado por `{favorites_count: -1, title_search: 1}`, con el índice correspondiente.
- **Rationale**: FR-040; el desempate es alfabético sobre el título normalizado.

## V2-R12. Mejor calificados

- **Decision**: `{rating_users: {$gte: 5}}` ordenado por `{rating_avg: -1, rating_users: -1, title_search: 1}`, con un índice `{rating_avg: -1, rating_users: -1, title_search: 1}`. El promedio se muestra con un decimal.
- **Rationale**: FR-046 con las interpretaciones confirmadas.

## V2-R13. Registro de acciones (auditoría ampliada)

- **Decision**:
  - `entity_type` se amplía con `store_application`, `review`, `review_report` y `notification` (este último no se audita).
  - `action` se amplía con `approve`, `reject`, `suspend`, `activate`, `assign_owner`, `hide`, `unhide`, `delete_permanent`, `dismiss`, `password_change`, `status_change` (reservas) y `role_change` (al aprobar una solicitud).
  - `auditService.record` añade una lista de campos que nunca se guardan: `password_hash`, `token_version`, `comment` en `delete_permanent`, y `*_search`.
  - Endpoint `GET /auditLogs` con filtro por `entity_type`.
- **Rationale**: FR-050, FR-052 y FR-053. Reutiliza la inmutabilidad de V1 (hooks `pre`).

## V2-R14. Ciclo de vida de la librería

- **Decision** (`storeLifecycleService`, todo en transacción, auditado y notificado):
  - **Aprobar**: la solicitud pasa a `approved`, `User.role = 'store'` y se crea `Store` con `owner_user_id`, `status: 'active'` y `pickup_window_days: DEFAULT_PICKUP_DAYS` (3). Se notifica.
  - **Rechazar**: la solicitud pasa a `rejected` con `rejection_reason` obligatorio. Se notifica.
  - **Suspender**: `status: 'suspended'`; las reservas `pending` pasan a `rejected` con `close_reason: 'store_suspended'` (se libera `active_reservations` y se avisa a los lectores); se hace `refreshBookOffers` de todos sus libros.
  - **Activar**: `status: 'active'` y `refreshBookOffers`.
  - **Asignar propietario** (solo tiendas sin propietario): el usuario debe ser lector o librería sin tienda; pasa a `store`. Si tenía una solicitud pendiente, se rechaza sola con el motivo «Se te asignó un establecimiento existente» (decisión de M3, 2026-10-22).
  - **Retirar tienda**: la cascada de V1 ampliada (V2-R15). Si la tienda tenía propietario, la cuenta vuelve a ser de lector (`role_change` auditado) y puede solicitar otra librería (decisión de M3, 2026-10-22).

  Un índice único parcial `{user_id}` con `status: 'pending'` impide tener dos solicitudes pendientes.
- **Rationale**: FR-019, FR-020, FR-025 y FR-036 a FR-038, con la decisión D7.

## V2-R15. Bajas en cascada ampliadas

- **Decision**:
  - **Retirar un libro**: cancela sus reservas activas con `close_reason: 'book_removed'`, liberando lo retenido y avisando; borra sus `Favorite`, sus `Review` y sus `ReviewReport`, y sus `StoreBook`.
  - **Retirar una tienda**: cancela sus reservas activas con `store_removed` y borra sus `StoreBook`; el historial de reservas se conserva.
  - Cada `deletionImpact` informa de las reservas activas, los favoritos y las reseñas afectados.
- **Rationale**: los casos límite de la spec; las copias de V1 (`book_title`, `store_name`) mantienen legible el historial.

## V2-R16. Interfaz

- **Decision**:
  - **Navegación**: `NavBar` según el rol. El lector ve Inicio, Categorías, Mejor calificados, Populares, Favoritos, Reservas y Perfil; la librería añade «Mi librería» y el administrador, «Administración». En móvil, el menú se abre con un botón accesible.
  - **Categorías**: `CategorySelect` (un `select` nativo accesible) sustituye a los botones de colores en el catálogo y en la portada. `/categories` lista las categorías como enlaces.
  - **Portada**: `cover_url` debe empezar por `https://` y tener como mucho 500 caracteres. `BookCover` usa `loading="lazy"`, un `alt` con el título y una portada genérica (SVG en línea con clases de Tailwind) si no hay URL o la imagen falla.
  - **Protección de rutas**: `RequireAuth` y `RequireRole(roles)`.
  - **Estado global**: `NotificationsContext` guarda el contador de no leídas y el *polling*.
  - **Estados vacíos**: se reutiliza `EmptyState` en todas las listas.
- **Rationale**: FR-008 a FR-014, sin estilos en línea ni dependencias nuevas.

## V2-R17. Favoritos, reseñas y reportes del lector (decisiones de M5, aprobadas por el usuario el 2026-10-23)

Detalles que la spec, el contrato y V2-R10 y V2-R11 no fijan, resueltos al implementar M5:

- **Reseña vigente con la misma fecha**: si dos reseñas de un lector sobre un libro tienen el mismo `created_at`, cuenta la creada después (`_id` mayor). La regla es la misma en `recomputeBookRating` y en `is_current`.
- **`GET /reviews/mine`**: cada `Review` añade `status` (`visible` o `hidden`) y `book: {id, title}`, como ya hace `GET /reviewReports`. Sin ellos, «Mis reseñas» no puede marcar las reseñas «en revisión» ni decir de qué libro es cada una.
- **`is_favorite` en la ficha**: `GET /books/:id` también lo incluye con sesión de lector, porque `BookDetail` amplía `BookSummary`. `GET /favorites` lo devuelve siempre a `true`, del favorito más reciente al más antiguo.
- **Reseñas ocultas por moderación**: su autor puede editarlas y borrarlas, y siguen ocultas hasta que decida el administrador (M6). Una reseña borrada por su autor responde `404` a todo.
- **Reportes**:
  - Solo se reportan reseñas `visible`; una oculta, borrada o inexistente responde `404`.
  - Reportar la propia responde `400 OWN_REVIEW`, un código nuevo.
  - La descripción es opcional con los motivos distintos de «Otro»; vacía, se guarda como `null`.
  - Si el autor borra una reseña con reportes pendientes, estos siguen pendientes: M6 decide cómo mostrarlos.
- **Baja de un libro**: `deletionImpact.reviews` cuenta las reseñas `visible` y `hidden`. La cascada borra los favoritos, las reseñas y sus reportes sin una entrada de auditoría por documento: basta la entrada `book`/`delete`, cuyo `before` conserva `favorites_count` y `reviews_count`.
- **Interfaz**:
  - El botón de favorito de un visitante es un botón con `aria-pressed="false"` que lleva a `/login?next=`, no un enlace.
  - En `BookCard`, el botón va fuera del enlace de la tarjeta para no anidar controles interactivos.
  - En el menú, «Perfil» (`/me`) solo se marca como activo en su propia página, no en `/me/favorites` ni en `/me/reviews`.
- **Datos de demostración (T086)**: los favoritos y las reseñas de ejemplo usan solo las cuentas de lector de T054 con el rol `user`. Si un correo de demostración pertenece a una cuenta con otro rol, `seed:demo` no la toca ni la usa, y lo dice en su informe. La tienda demo solo se asigna a una cuenta con el rol `store` (corrección B2 de la revisión de seguridad de M3).

## V2-R18. Detalles de M4: reservas, notificaciones y suspensión (decisiones de M4, aprobadas por el usuario el 2026-10-23)

- **Decision**:
  - **Librería suspendida**: solo confirma recogidas. Aceptar, rechazar y cancelar llevan `requireActiveStore` (`403 STORE_SUSPENDED`). El contrato marcaba como **activa** solo `accept`, pero la clarificación D7 («la librería solo puede confirmar recogidas») y la convención de las escrituras de librería mandan; el contrato se ha corregido.
  - **Estado de la tienda dentro de la transacción** (correcciones B1 y B3 de la revisión de seguridad de M3): toda escritura de `/myStore` (inventario, datos y reservas, salvo `pickup`) «bloquea» la tienda con `Store.updateOne({_id, owner_user_id, status: 'active'}, {$set: {updated_at}})` dentro de su transacción (`storeGuardService.lockActiveOwnStore`). La suspensión y la retirada escriben el mismo documento, así que una de las dos transacciones aborta y `withTransaction` la reintenta con el estado nuevo; si la tienda ya no está activa responde `403 STORE_SUSPENDED`, o `403 NO_STORE` si ya no existe. `updateMyStore` vuelve a leer la tienda en la transacción (`findActiveOwnStore`) y `errorHandler` traduce `DocumentNotFoundError` a `404 NOT_FOUND`.
  - **Vencimiento antes de actuar**: cada acción sobre una reserva vence primero, en su propia transacción, la reserva si ya pasó su plazo (V2-R8) y después aplica la acción en otra transacción. Si se hiciera en la misma, el `409` de la acción revertiría también el vencimiento. Una recogida después de la fecha límite responde `409 INVALID_TRANSITION` porque la reserva ya está vencida.
  - **Acciones y avisos**: la tabla vive en `reservationTransitions.js`; el nombre de cada acción de cierre es su `close_reason`. La recogida no avisa a nadie (la tabla de data-model.md no lo pide; el tipo `reservation_picked_up` queda sin uso). La librería recibe `store_suspended` al suspenderla; la reactivación no avisa (no hay tipo para ello). Las tiendas de V1 sin propietario no reciben avisos.
  - **Auditoría**: se auditan como `status_change` las transiciones de la librería, del sistema (`user_id: null`) y las del administrador al suspender o retirar (con el administrador como actor). Las del lector no (FR-052).
  - **Impacto de la suspensión**: `GET /stores/:id/deletionImpact` añade `pending_reservations` (las que se rechazarían al suspender), que el diálogo «Suspender» muestra. No hace falta un endpoint nuevo.
  - **`GET /config`**: añade `pickup_window` (ya en el contrato) y `notification_poll_ms` (`NOTIFICATION_POLL_MS`), que la SPA usa para el *polling* de la campana (60 000 ms si no llega).
  - **Rechazo automático al asignar una tienda** (decisión de M3): el aviso `application_rejected` enlaza a `/store`, porque la cuenta ya es de librería. *Sustituido por T112 (V2-R19): ahora la solicitud se aprueba.*
- **Rationale**: FR-026 a FR-038 y D7 sin endpoints nuevos; las correcciones B1 y B3 cierran la ventana entre `loadOwnStore` y la transacción.

## V2-R19. Ajustes de la fase 7b (pedidos por el usuario el 2026-10-23 y decididos el 2026-10-24)

- **Decision**:
  - **T106, panel de notificaciones**: la campana de la cabecera es un botón (`aria-expanded`, `aria-controls`) que despliega `NotificationsPanel` en la misma página: tarjetas con la fecha, la marca «Nueva» y el texto, de la más reciente a la más antigua y con «Cargar más». Abrir una tarjeta la marca como leída y lleva a su `link`; hay «Marcar todas como leídas» y «Ver todas» (`/notifications`, la página de M4). Se cierra con Esc (el foco vuelve a la campana), con un clic fuera y al navegar. No hay endpoints nuevos.
  - **T107**: `POST /books` de una librería «bloquea» su tienda activa dentro de la transacción del alta (`lockActiveOwnStore`, como el resto de escrituras de librería en V2-R18).
  - **T108, CSP de portadas**: la lista fija `COVER_HOSTS` (variable de entorno separada por comas; por defecto `covers.openlibrary.org`) alimenta tres cosas: la CSP de la API (`helmet`, con `img-src 'self' data: https://<host>…` y `frame-ancestors 'none'`), la CSP de la SPA (una etiqueta `meta` que inyecta el *build* de Vite leyendo la misma variable) y la validación de `cover_url` (`400` si su dominio no está en la lista). `GET /config` expone `cover_hosts` y el formulario de libro los muestra en la ayuda. Cambiar la lista exige reiniciar la API y volver a compilar la SPA. *Corregido el 2026-10-25*: la CSP también se aplica al destino de una redirección, y `covers.openlibrary.org` redirige a `archive.org` y de ahí a `ia*.us.archive.org`, así que en la versión compilada no se veía ninguna portada. `img-src` añade los destinos conocidos de cada dominio (`COVER_REDIRECT_HOSTS`: `archive.org` y `*.archive.org` para Open Library); la validación de `cover_url` no cambia.
  - **T109 y T110, topes**: `stock` ≤ 50 por oferta y todo precio (`store_price_cents` y `price_cents`) ≤ $10,000.00 (1 000 000 centavos), en el modelo, en zod y en el cliente (`backend/src/models/limits.js`).
  - **T111, revisión de precios altos**: un precio de una librería de más de $3,000.00 (300 000 centavos) espera la decisión del administrador en la colección `price_reviews` (una revisión pendiente por oferta o por libro, con un índice único parcial).
    - *Alta de una oferta*: se guarda con `is_listed: false` y `pending_price_cents`. No aparece en la ficha pública, no cuenta en los filtros de precio ni de disponibilidad (`refreshBookOffers`) y no se puede reservar (`404`).
    - *Subida*: si el precio nuevo supera el umbral **y** el publicado, se guarda en `pending_price_cents` y se sigue mostrando `store_price_cents`. Una bajada, o cualquier precio de $3,000.00 o menos, se aplica al momento y retira la revisión pendiente. Un segundo cambio actualiza la revisión pendiente en lugar de abrir otra.
    - *Precio de referencia* de un libro que propone una librería: el libro se publica sin `price_cents` y la respuesta de `POST /books` incluye `pending_price_cents`. Los precios que fija el administrador no se revisan.
    - *Decisión*: `POST /priceReviews/:id/approve` publica el precio (y la oferta). `POST /priceReviews/:id/reject` exige un motivo de 1 a 200 caracteres: una oferta nueva se retira (nunca fue pública), una subida conserva el precio anterior y el libro sigue sin precio de referencia. La librería recibe `price_review_approved` o `price_review_rejected` con el motivo completo (el título se acorta a 34 caracteres para que el aviso quepa en 300). Una revisión ya decidida responde `409 REVIEW_DECIDED`; si la oferta o el libro ya no existen, `409 REVIEW_TARGET_GONE`.
    - *Auditoría*: `price_review` con `create`, `update`, `approve` y `reject`, y el cambio resultante sobre `store_book` o `book`, en la misma transacción.
    - *Bajas*: retirar la oferta retira su revisión pendiente; borrar el libro o la tienda borra sus revisiones.
  - **T112, solicitud obligatoria**: `POST /stores/:id/assignOwner` solo acepta un lector con una solicitud **pendiente** (`400` en `user_id` si no la tiene). La solicitud pasa a `approved` con el `store_id` de la tienda asignada, se audita como `approve` y el lector recibe `application_approved`. Sustituye el rechazo automático de M3 (V2-R14 y V2-R18).
- **Rationale**: hallazgos informativos I3, I4 e I5 de la revisión de seguridad de M3 y peticiones del usuario. La revisión de precios usa una colección propia para tener la cola paginada y el historial de decisiones sin tocar el esquema público de `Book`.

## V2-R20. Rankings, moderación y paneles (decisiones de M6, 2026-10-24)

Detalles que la spec, el contrato y V2-R10 a V2-R13 no fijan, resueltos al implementar M6:

- **Decision**:
  - **Rankings**: `GET /rankings/popular` y `/rankings/topRated` añaden `_id` como último criterio de orden, para que la paginación sea estable cuando coinciden todos los demás. Con sesión de lector marcan `is_favorite`, igual que el catálogo. El mínimo de lectores de Mejor calificados es `MIN_TOP_RATED_USERS` (5 por defecto), y la SPA lo lee de `GET /config` para sus textos.
  - **Transiciones de moderación**: `hide` solo desde `visible` y `unhide` solo desde `hidden`; si no, `409 INVALID_TRANSITION`. `delete` vale desde cualquier estado.
  - **Reportes al decidir**: `hide` y `unhide` resuelven todos los reportes pendientes de la reseña (`resolution` `hidden` o `unhidden`). `delete` borra la reseña y **todos** sus reportes (data-model § Review), así que la cola de resueltos nunca muestra `deleted`. `dismiss` cierra solo el reporte indicado: otros lectores pueden haberla reportado por otros motivos. Un reporte ya resuelto responde `409 REPORT_RESOLVED`.
  - **Nota del administrador**: el `note?` del contrato se guarda en los reportes que resuelve (`ReviewReport.resolution_note`, hasta 500 caracteres) y en la auditoría (`after.moderation_note`). En `delete_permanent`, `before` sigue sin `comment` y `after` solo contiene la nota.
  - **Reseña borrada por su autor con reportes pendientes** (V2-R17 lo dejaba para M6): sigue en la cola con `review.status = 'deleted'` y `comment: null`, porque su texto no se muestra a nadie (FR-044). El administrador puede descartar los reportes o eliminarla definitivamente; ocultarla o volver a mostrarla responde `409`.
  - **`GET /reviewReports`**: `status` es `pending` (por defecto) o `resolved`. Los pendientes salen del más antiguo al más reciente (es una cola) y los resueltos, al revés. Cada elemento añade `status`, `resolution`, `resolution_note` y `resolved_at`. `POST /reviews/:id/moderation` responde `Review` con `status` y `book`, como `GET /reviews/mine`.
  - **Sección Reseñas** (`GET /admin/reviewStats`): solo los libros con `reviews_count > 0`. `q` busca en el título y los autores igual que el catálogo, y `sort` es `reviews` (por defecto), `rating` o `title`, siempre con desempate por título y `_id`. Nuevo índice `{reviews_count: -1, title_search: 1}`. Los comentarios desplegables usan `GET /books/:id/reviews`, así que solo muestran las reseñas visibles.
  - **Registro de acciones**: `GET /auditLogs` ordena por `{created_at: -1, _id: -1}`, valida `entity_type` contra la lista del modelo (`400` si no está) y devuelve `user: null` para el sistema o para una cuenta que ya no existe. No hay rutas de escritura: `PUT`, `PATCH` y `DELETE /auditLogs/:id` responden `404`.
  - **Panel `/admin`**: los contadores de solicitudes, reportes y precios pendientes salen del `total` de cada listado de pendientes, sin un endpoint nuevo. Si una cola falla, su tarjeta dice «Pendientes: no disponible» y las demás siguen funcionando.
  - **Menú**: «Mejor calificados» y «Populares» van después de «Catálogo» para todos los roles.
- **Rationale**: FR-040, FR-046 y FR-048 a FR-053 sin endpoints fuera del contrato. Resolver todos los reportes al ocultar evita dejar en la cola reportes de una reseña que ya no es pública; descartar uno solo respeta los motivos de los demás lectores.

## V2-R21. Cierre de M7: rendimiento, licencias y validación (2026-10-25)

- **Decision**:
  - **Rendimiento (T098)**: en lugar de repetir en la prueba los filtros de cada controlador, se activa el *profiler* de MongoDB (nivel 2) y se lanzan las peticiones HTTP reales; así se comprueban también los `countDocuments` de la paginación, los `populate` y las consultas auxiliares. La prueba encontró 10 `COLLSCAN`, que se corrigieron:
    - Los listados desempatan por `_id`, y sin `_id` en el índice el planificador prefería recorrer la colección y ordenar en memoria: los índices de orden pasan a terminar en `_id` (`{title_search, _id}`, `{created_at, _id}`, `{favorites_count, title_search, _id}`, `{rating_avg, rating_users, title_search, _id}`, `{reviews_count, title_search, _id}` y los dos de `audit_logs`).
    - El recuento de Mejor calificados (`{rating_users: {$gte: n}}`) no tenía índice: `{rating_users: 1}`.
    - Una igualdad sobre `owner_user_id` no activa el índice parcial único (su filtro es `$type: 'objectId'`): índice normal `owner_user_id_lookup` para `loadOwnStore`.
    - `paginate` usa `estimatedDocumentCount()` cuando no hay filtro: `countDocuments({})` recorre la colección.
    - Con el volumen de la tarea, las medianas quedan entre 5 y 18 ms. Ninguna operación supera los 200 ms, así que no hay nada que anotar en Complexity Tracking.
  - **Licencias (T099)**: `npm run licenses` recorre `npm ls --all` (sin las opcionales y *peer* que no están instaladas, y recorriendo los workspaces) y compara con la constitución. El primer resultado mostró licencias fuera de la lista en herramientas de compilación, lint y pruebas, y el usuario aprobó la enmienda 1.0.2 (MIT-0, CC0-1.0 y BlueOak-1.0.0 en transitivas; CC-BY-4.0 solo en paquetes de datos; MPL-2.0 solo en `lightningcss`; ninguna de las dos en el árbol de producción, que se comprueba con `npm ls --omit=dev`).
  - **Entorno de validación (T101 y T102)**: por decisión del usuario, los escenarios se recorren contra una base **en memoria** (`npm run dev:memory`) en vez de una base aislada en Atlas. El script fija sus propias variables sensibles con valores de prueba y sube `AUTH_RATE_LIMIT_MAX` para la sesión de validación.
  - **Fallos corregidos en la validación**: B1, una reseña oculta solo se podía volver a mostrar o eliminar desde un reporte pendiente, y ocultarla resuelve todos sus reportes; ahora las acciones dependen del estado de la reseña. B2, el panel de notificaciones se abría fuera de la pantalla cuando la campana quedaba a la izquierda (menú móvil, cabecera partida); ahora se alinea hacia el lado de la pantalla en el que está la campana.
  - **Propuestas sin aplicar**: las de accesibilidad y responsive (H1 a H10 de `checklists/validation.md`) se proponen aparte, como pide T101.
- **Rationale**: SC-002, la constitución § Licencias y la validación de los 12 escenarios sin tocar los datos de Atlas.
