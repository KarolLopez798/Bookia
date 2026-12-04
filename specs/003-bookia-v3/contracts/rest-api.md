# Contrato de la API REST: cambios de V3

Amplía `specs/002-bookia-v2/contracts/rest-api.md`. Mismas convenciones: base `/api`, JSON en `snake_case`, rutas en `camelCase`, errores `{ error: { code, message, details? } }`, paginación `{ items, page, limit, total, total_pages }` con 20 elementos.

## Gestión de usuarios y administradores (historias 1 y 6) · rol `admin`

| Método y ruta | Descripción | Respuestas |
|---|---|---|
| `GET /admin/users?q=&role=&status=&page=` | Lista paginada: `id, name, email, role, status, created_at` y, desde N3, `email_verified` | 200 |
| `GET /admin/users/:id/deactivationImpact` | `{ active_reservations, pending_application: bool, store: {id, name, status, pending_reservations, accepted_reservations} \| null }` | 200, 404 |
| `POST /admin/users/:id/deactivate` | Cuerpo `{ reason? }` (máx. 300). Efectos de FR-003 | 200 con el usuario; 409 `CANNOT_DISABLE_SELF`, `LAST_ADMIN`, `ALREADY_DISABLED` |
| `POST /admin/users/:id/reactivate` | Reactiva la cuenta (no la librería) | 200; 409 `ALREADY_ACTIVE` |
| `POST /admin/users/:id/grantAdmin` | `user → admin`. Cancela sus reservas activas y rechaza su solicitud de librería pendiente. No cierra su sesión | 200; 409 `NOT_A_READER`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_DISABLED` |
| `POST /admin/users/:id/revokeAdmin` | `admin → user` | 200; 409 `LAST_ADMIN`, `NOT_AN_ADMIN` |

`POST /stores/:id/activate` (V2) responde 409 `OWNER_DISABLED` si la cuenta propietaria está desactivada.

Todas registran su acción en el registro. Lector y librería reciben 403; anónimo, 401.

## Recuperación de contraseña y verificación (historia 3) · públicas salvo indicación

| Método y ruta | Descripción | Respuestas |
|---|---|---|
| `POST /auth/passwordReset` | `{ email }`. Respuesta idéntica exista o no la cuenta | 202 `{ message }`; 429 si se supera el límite |
| `GET /auth/passwordReset/:token` | ¿Es válido el enlace? Para mostrar el formulario o el aviso | 200 `{ valid: true }`; 410 `TOKEN_INVALID` |
| `POST /auth/passwordReset/:token` | `{ password }` con la política de V2. Cambia la contraseña, cierra sesiones, reinicia el bloqueo y verifica el correo | 204; 410 `TOKEN_INVALID`; 422 política |
| `POST /auth/emailVerification/:token` | Verifica el correo. Abrir otra vez el enlace de una cuenta ya confirmada no es un error | 200 `{ email_verified: true }`; 410 `TOKEN_INVALID` |
| `POST /me/emailVerification` | Autenticado. Reenvía el correo de verificación | 202; 409 `ALREADY_VERIFIED`; 429 |

`POST /auth/register` (V2) pasa a devolver `email_verified: false` y a encolar el correo de verificación. `GET /auth/me` añade `email_verified`.

**Bloqueo por correo sin verificar**: `POST /reservations`, `POST /books/:id/reviews`, `POST /reviewReports` y `POST /storeApplications` responden 403 `EMAIL_NOT_VERIFIED` a una cuenta sin verificar. Si el servidor no envía correo (`MAIL_TRANSPORT=none`) no se exige, porque nadie podría confirmarlo.

## Avisos externos (historia 2) · autenticado

| Método y ruta | Descripción | Respuestas |
|---|---|---|
| `GET /me/notificationSettings` | `{ email: bool, email_available: bool, push_public_key, push_subscriptions: [{id, endpoint, user_agent, created_at}] }` | 200 |
| `PATCH /me/notificationSettings` | `{ email: bool }` | 200 |
| `POST /me/pushSubscriptions` | `{ endpoint }` de la suscripción del navegador. Si ya era de otra cuenta, pasa a esta | 201; 400 si el `endpoint` no es de un servicio push admitido; 409 `PUSH_UNAVAILABLE` |
| `POST /me/pushSubscriptions/unsubscribe` | `{ endpoint }`. Quita este navegador, también al cerrar sesión | 204 |
| `DELETE /me/pushSubscriptions/:id` | Quita otro navegador de la cuenta | 204; 404 |
| `GET /notifications?unread=1&limit=1` | V2 con el filtro nuevo `unread`; la usa el *service worker* | 200 |

## Portadas (historia 5)

| Método y ruta | Descripción | Respuestas |
|---|---|---|
| `POST /covers` | Admin o librería activa. Cuerpo binario (`image/webp`, `image/jpeg` o `image/png`, ≤ 5 MB). Solo guarda la imagen; se asocia al guardar el libro | 201 `{ cover_file_id }`; 415 `UNSUPPORTED_IMAGE`; 413 `IMAGE_TOO_LARGE`; 422 `INVALID_IMAGE`; 429 |
| `GET /covers/:id` | Público. Sirve la imagen con caché inmutable | 200; 404 |

`POST /books` y `PATCH /books/:id` (V2) aceptan `cover_file_id` además de `cover_url`; enviar los dos con valor es un 400. El archivo tiene que existir, haberlo subido quien guarda el libro y no estar en otro. Al guardar, la portada anterior se sustituye y su archivo se borra; con los dos a `null`, el libro queda sin portada.

## Reseñas (historia 7)

| Método y ruta | Descripción | Respuestas |
|---|---|---|
| `GET /admin/reviews/removed?page=` | Admin. Reseñas eliminadas por moderación, con libro, autor, texto, calificación y fecha | 200 |
| `POST /admin/reviews/:id/restore` | Admin. `removed → visible` y recálculo | 200; 409 `NOT_REMOVED`; 404 si el libro ya no existe |
| `POST /reviews/:id/recover` | Autor. `deleted → visible` dentro de 30 días; si la moderación la había ocultado, vuelve a `hidden` | 200; 409 `RECOVERY_EXPIRED`, `NOT_DELETED`; 404 si no es su autor, como las demás rutas de V2 |
| `GET /reviews/mine` | V2; ahora incluye las `deleted` recuperables con `recoverable_until` | 200 |

La acción `delete` de la moderación (V2) pasa a dejar la reseña en `removed` y sus reportes pendientes, resueltos como `deleted`. Sobre una reseña que ya borró su autor sigue siendo definitiva: desaparece con sus reportes.

## Librerías (historia 8)

Sin cambios en la API: los enlaces a Google Maps se construyen en el cliente con la `address` que ya devuelven las ofertas y la ficha de la librería.

## Seguridad (historia 10) · todas las rutas

- **Origen**: `POST`, `PUT`, `PATCH` y `DELETE` con una cabecera `Origin` que no sea de Bookia responden 403 `ORIGIN_NOT_ALLOWED` sin ejecutarse. Sin `Origin` se aceptan, salvo que `Sec-Fetch-Site` sea `cross-site`.
- **CORS**: `Access-Control-Allow-Origin` solo con un origen de la lista, `Access-Control-Allow-Credentials: true` y `Vary: Origin`. A los demás no se les envía ninguna cabecera de CORS.
- **Datos ajenos**: siguen respondiendo 404, como en V2. La regla de propiedad no añade códigos nuevos.
- **Cabeceras**: las de V3-R13 en todas las respuestas; `Cache-Control: no-store` en la API salvo `GET /covers/:id`.
- **Fuera de `/api`** (solo en producción): archivos de la SPA; una ruta desconocida devuelve `index.html`.

## Errores nuevos

`ORIGIN_NOT_ALLOWED`, `EMAIL_NOT_VERIFIED`, `TOKEN_INVALID`, `ALREADY_VERIFIED`, `LAST_ADMIN`, `CANNOT_DISABLE_SELF`, `ALREADY_DISABLED`, `ALREADY_ACTIVE`, `OWNER_DISABLED`, `NOT_A_READER`, `NOT_AN_ADMIN`, `ACCOUNT_DISABLED`, `UNSUPPORTED_IMAGE`, `IMAGE_TOO_LARGE`, `INVALID_IMAGE`, `NOT_REMOVED`, `NOT_DELETED`, `RECOVERY_EXPIRED`, `PUSH_UNAVAILABLE`.
