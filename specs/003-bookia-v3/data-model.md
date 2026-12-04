# Data Model: Bookia V3

**Feature**: [spec.md](./spec.md) · **Research**: [research.md](./research.md)

Parte del modelo de V2 (`specs/002-bookia-v2/data-model.md`). Aquí solo se describen los cambios. Campos en `snake_case`, *timestamps* `created_at` y `updated_at` como en V2.

## User (cambios)

| Campo | Tipo | Reglas |
|---|---|---|
| `email_verified_at` | Date o `null` | `null` = sin verificar. La migración `migrate:v3` lo fija a `created_at` en las cuentas existentes |
| `notify_email` | Boolean, por defecto `true` | Canal de correo; solo se usa si el correo está verificado |
| `role` | `user` \| `store` \| `admin` | Sin cambios en los valores. `user` ↔ `admin` puede cambiar desde la aplicación (historia 6); `store` no |
| `status` | `active` \| `disabled` | Sin cambios en los valores; ahora lo cambia el administrador desde la aplicación |
| `token_version` | Number | Se incrementa también al desactivar y al recuperar la contraseña. No al cambiar de rol: cada petición lee el rol de la base, y así quien pasa a administrador entra al panel sin volver a iniciar sesión (FR-025) |

**Campo interno nuevo**: `admin_lock` (Number), que serializa los cambios que afectan a administradores (V3-R1). No sale en la API ni en la auditoría.

**Índice nuevo**: `{ created_at: -1, _id: -1 }`, el orden del listado de la gestión de usuarios.

**Transiciones**:
- `active → disabled`: solo un administrador, nunca sobre sí mismo ni sobre el último administrador activo. Efectos de FR-003.
- `disabled → active`: solo un administrador. No reactiva la librería suspendida.
- `user → admin`: solo un administrador, sobre un lector activo con `email_verified_at`. Cancela sus reservas activas y rechaza su solicitud de librería pendiente.
- `admin → user`: solo un administrador, nunca dejando cero administradores activos.

## AccountToken (nuevo)

Enlaces de un solo uso (V3-R5).

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id` | ObjectId → User | Obligatorio |
| `purpose` | `password_reset` \| `email_verification` | Obligatorio |
| `token_hash` | String | SHA-256 del token en hexadecimal; nunca se guarda el token en claro |
| `expires_at` | Date | 1 h (`password_reset`) o 24 h (`email_verification`) |
| `used_at` | Date o `null` | Al usarlo |

**Índices**: `{ token_hash: 1 }` único; `{ user_id: 1, purpose: 1, created_at: -1 }` para invalidar los anteriores y limitar envíos; TTL sobre `expires_at` con 7 días de margen.

**Reglas**: crear uno nuevo marca como usados los anteriores del mismo `user_id` y `purpose`. Es válido si `used_at` es `null` y `expires_at` es futuro.

## PushSubscription (nuevo)

| Campo | Tipo | Reglas |
|---|---|---|
| `user_id` | ObjectId → User | Obligatorio |
| `endpoint` | String (https) | Obligatorio, único; dominio de un servicio push conocido |
| `user_agent` | String, opcional, máx. 300 | Para mostrar «este navegador» en el perfil |

**Índices**: `{ endpoint: 1 }` único; `{ user_id: 1 }`.

**Reglas**: se elimina al desactivarla, al cerrar sesión en ese navegador, al desactivar la cuenta o cuando el servicio push responde `404` o `410`.

## OutboundMessage (nuevo)

Cola de avisos externos (V3-R3).

| Campo | Tipo | Reglas |
|---|---|---|
| `channel` | `email` \| `push` | Obligatorio |
| `user_id` | ObjectId → User | Obligatorio |
| `kind` | `notification`, `password_reset` o `email_verification` | Obligatorio |
| `notification_id` | ObjectId → Notification, opcional | El aviso interno del que nace |
| `subscription_id` | ObjectId → PushSubscription, opcional | Solo en push. El texto y los enlaces se generan al enviar: la cola nunca contiene un enlace de un solo uso |
| `status` | `pending` \| `sent` \| `failed` \| `skipped` | Por defecto `pending`. `skipped`: ya no hacía falta (canal o cuenta desactivados, correo ya confirmado) |
| `attempts` | Number | 0 a 5 |
| `next_attempt_at` | Date | Siguiente envío |
| `last_error` | String, opcional, máx. 500 | Sin datos personales |
| `priority` | Number | 0 normal, 1 cuenta (recuperación y verificación) |

**Índices**: `{ status: 1, priority: -1, next_attempt_at: 1 }`; TTL de 30 días sobre `updated_at` para los `sent` y `failed`.

**Transiciones**: `pending → sent`; `pending → pending` (reintento con espera 1, 5, 15 y 60 min); `pending → failed` al quinto intento.

## Review (cambios)

| Campo | Tipo | Reglas |
|---|---|---|
| `status` | `visible` \| `hidden` \| `removed` \| `deleted` | Se añade `removed` (eliminada por moderación, restaurable) |
| `removed_at`, `removed_by` | Date, ObjectId → User | Al eliminar por moderación |
| `deleted_at` | Date | Al borrar el autor; plazo de recuperación de 30 días |
| `comment` | String | Se conserva en `removed` y durante 30 días en `deleted`; después, `null` |

**Transiciones**:
- `visible | hidden → removed` (administrador) y `removed → visible` (administrador, restaurar).
- `visible | hidden → deleted` (autor) y `deleted → visible` (autor, antes de 30 días desde `deleted_at`). Si estaba oculta vuelve a `hidden`: borrar y recuperar no sirve para saltarse la moderación.
- `deleted` → desaparece, si el administrador la elimina desde un reporte pendiente.
- `deleted` con más de 30 días: un trabajo cada hora pone `comment: null` y la reseña ya no se puede recuperar.
- Las reseñas eliminadas antes de V3 no existen (moderación) o no tienen fecha de borrado (autor): no son recuperables, y el mismo trabajo vacía su texto.

**Índices nuevos**, parciales: `{ status: 1, removed_at: -1, _id: -1 }` sobre `removed` y `{ status: 1, deleted_at: 1 }` sobre `deleted`.

## Book (cambios)

| Campo | Tipo | Reglas |
|---|---|---|
| `cover_file_id` | ObjectId → archivo GridFS `covers`, opcional | Excluyente con `cover_url`: al fijar uno se borra el otro. Índice parcial |

La API expone una sola `cover_url` calculada: `/api/covers/<cover_file_id>` si hay archivo, o la URL externa de V2.

## Archivo de portada (GridFS, bucket `covers`)

| Campo | Reglas |
|---|---|
| `length` | ≤ 5 MB (en la práctica, unos 100 kB tras la reducción en el navegador) |
| `metadata` | `{ content_type, width, height, uploaded_by }`. El tipo sale del contenido, no de lo que declara quien sube |

**Reglas**: antes de guardarla se quitan los metadatos (EXIF con la ubicación, XMP, comentarios y datos añadidos al final). El archivo cuenta cuando un libro lo usa; el trabajo `purgeOrphanCovers` borra cada hora los que lleven más de 24 h sin que ninguno lo haga.

## Reservation (cambios)

`close_reason` admite dos valores nuevos: `account_deactivated` («Se desactivó la cuenta del lector») y `account_role_changed` («La cuenta del lector ya no puede reservar», al nombrarlo administrador).

## Reglas de propiedad (N10)

No cambian los datos. Definen qué añade `ownerPolicy` a cada operación hecha al atender una petición (V3-R11). El administrador no tiene límite de dueño; sus rutas siguen exigiendo el rol.

| Colección | Dueño | Lectura | Escritura |
|---|---|---|---|
| `favorites`, `notifications`, `push_subscriptions` | `user_id` | Solo las propias | Solo las propias |
| `store_applications` | `user_id` | Solo las propias | Solo las propias |
| `account_tokens`, `outbound_messages` | — | Solo interna | Solo interna |
| `reservations` | `user_id` (lector) o `store_id` (librería) | Las del lector o las de su librería | Igual que la lectura |
| `store_books`, `price_reviews` | `store_id` | `store_books`: pública. `price_reviews`: las de su librería | Solo las de su librería |
| `reviews` | `user_id` | Pública (las no visibles las filtra su controlador) | Solo las propias |
| `review_reports` | `reporter_id` | Solo las propias | Solo crear las propias |
| `stores` | `owner_user_id` | Pública | Solo la propia |
| `users` | `_id` | Interna: la sesión, el registro y el acceso; ningún controlador expone otra cuenta | Solo la propia |
| `audit_logs` | — | Solo administrador | Solo insertar |
| `books`, `authors`, `publishers`, `genres` | — | Pública | Sin regla de dueño: la deciden los roles |

## AuditLog (cambios)

Las cuentas usan las acciones de V2 `status_change` y `role_change` sobre el tipo `user`; las portadas, `update` sobre el libro. Solo hay una acción nueva, `restore`, para las reseñas (N7); eliminar sigue siendo `delete_permanent`. El registro sigue siendo inmutable y nunca guarda contraseñas, tokens ni el texto de las reseñas. V2 sí copiaba el texto al ocultar o volver a mostrar una reseña; V3 deja de hacerlo, porque el registro es permanente y el texto de una reseña borrada no (FR-028).
