# Implementation Plan: Bookia V3: cuentas, avisos externos, portadas, mapas y restauración

**Branch**: `003-bookia-v3` | **Date**: 2026-11-20 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/003-bookia-v3/spec.md` (aprobada por el usuario el 2026-11-20; el 2026-12-02 el usuario retiró la historia 4 y añadió la historia 10)

## Summary

V3 amplía Bookia V2 con nueve historias, en el orden que fijó el usuario: gestión de usuarios, avisos por correo y push, recuperación de contraseña y verificación del correo, portadas subidas, nombramiento de administradores, restauración de reseñas, enlaces a Google Maps, limpieza de datos y refuerzo de la seguridad.

El enfoque técnico está condicionado por la regla de licencias de la constitución: las bibliotecas habituales (`nodemailer`, `web-push`, `sharp`) no son admisibles. Por eso **V3 no añade ninguna dependencia de npm**:

- **Correo**: API HTTP de Brevo con `fetch`, detrás de un adaptador con transportes `brevo`, `console` y `memory`.
- **Push**: Web Push con VAPID firmado con `node:crypto` y mensajes sin contenido; el *service worker* recoge el aviso de la API.
- **Portadas**: se reducen en el navegador con `<canvas>`, se validan en el servidor por su firma real, se les quitan los metadatos y se guardan en GridFS de MongoDB.
- **Avisos externos**: viajan por una cola en MongoDB (`OutboundMessage`) con reintentos, para que un fallo externo nunca deshaga una reserva.
- **Seguridad**: MongoDB no tiene seguridad a nivel de fila, así que un *plugin* de Mongoose añade el filtro de dueño a cada operación y la cuenta de la base se limita a lo imprescindible. CORS pasa a una lista cerrada de orígenes que además bloquea las escrituras ajenas, y Express sirve también la SPA para que la página lleve todas las cabeceras.

Detalle y alternativas en [research.md](./research.md).

## Technical Context

**Language/Version**: JavaScript (ES2023, ESM) sobre Node.js 24 LTS; JSX en el frontend.

**Primary Dependencies**: las de V2, sin añadir ninguna.

- **Backend**: Express 5, Mongoose 8 (incluye el controlador de MongoDB con GridFS), zod 4, jsonwebtoken, bcrypt, cookie-parser, helmet, express-rate-limit, cors y dotenv. Se usan además `fetch` y `node:crypto`, nativos de Node 24.
- **Frontend**: React 19, React Router 7 (modo *data*), Vite 8, Tailwind 4 y Phosphor Icons. Se usan las API del navegador Push, Service Worker, Notifications y Canvas.

**Servicios externos** (todos con plan gratuito; credenciales por variables de entorno):

- **Brevo**: correo, 300 al día.
- **Servicios push** de los navegadores.
- **Google Maps**: solo enlaces, sin clave.

**Storage**: MongoDB 8 en *replica set*, con las colecciones de V2 y además `account_tokens`, `push_subscriptions`, `outbound_messages` y el bucket GridFS `covers` ([data-model.md](./data-model.md)).

**Testing**: Vitest con un umbral de cobertura del 70 %.

- **Backend**: Supertest y `MongoMemoryReplSet`. Los servicios externos se sustituyen por dobles: transporte de correo `memory` y `fetch` simulado para Brevo y los servicios push.
- **Frontend**: React Testing Library y jsdom.

**Target Platform**: Node 24 para la API; navegadores *evergreen* desde 360 px. Push funciona en Chrome, Edge y Firefox de escritorio y Android, y en Safari 16.4 o posterior; en iPhone y iPad, solo con Bookia añadida a la pantalla de inicio.

**Project Type**: aplicación web (API REST + SPA), monorepo con workspaces de npm.

**Performance Goals**:

- Endpoints por debajo de 200 ms (principio IV). Los envíos externos nunca se hacen dentro de la petición.
- 95 % de los avisos externos entregados en menos de 5 minutos (SC-002): la cola se procesa cada 30 s.

**Constraints**:

- Ninguna dependencia nueva.
- Ningún archivo de más de 300 líneas y sin estilos en línea.
- Cookie de sesión `Strict` intacta.
- Nada de datos personales en los avisos push.
- Respuestas idénticas en la recuperación de contraseña.
- Siempre al menos un administrador activo.
- Ninguna escritura en Atlas sin autorización expresa del usuario.

**Scale/Scope**:

- 9 historias, 36 requisitos funcionales y unos 25 endpoints nuevos o modificados.
- 5 páginas nuevas y cambios en unas 10.
- 3 colecciones nuevas, un bucket GridFS y 3 trabajos periódicos.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio | Cómo se cumple | Estado |
|---|---|---|
| I. Stack definido | Mismas versiones estables. Las API del navegador usadas (Push, Service Worker, Notifications, Canvas) son estándar y estables. | ✅ |
| II. Seguridad | La cookie de sesión sigue siendo `httpOnly`, `secure` y `SameSite=Strict`. Rutas de administración con `authenticate` + `requireRole('admin')`. Tokens de un solo uso aleatorios, guardados solo como SHA-256. bcrypt ≥ 10 rondas. Secretos de Brevo y VAPID solo en `.env`. N10 añade la regla de propiedad en la capa de datos, la lista cerrada de orígenes y las cabeceras en la página. Las entradas se validan con zod y las imágenes por su firma real. | ✅ |
| III. MongoDB + Mongoose | Colecciones nuevas con esquemas de Mongoose; las portadas en GridFS de la misma base, con el controlador que expone Mongoose | ✅ |
| IV. Rendimiento | Índices de [data-model.md](./data-model.md) en cada consulta nueva; los envíos externos van por la cola; las portadas se sirven con caché inmutable | ✅ |
| V. Código y estructura | Carpetas obligatorias. Nuevos `services/mail/` y `services/push/` con archivos pequeños; `jobs/` para la cola y las purgas | ✅ |
| VI. Testing ≥ 70 % | Unitarias de cada controlador con mocks. Integración de cada endpoint. Además: firma VAPID contra un vector conocido, validación de imágenes con archivos reales y maliciosos, carrera de los dos últimos administradores y respuesta idéntica de la recuperación. | ✅ |
| VII. Auditoría | Acciones nuevas en `audit_logs` (data-model § AuditLog), dentro de la misma transacción, sin tokens, contraseñas ni textos de reseñas | ✅ |
| Licencias | Sin dependencias directas ni transitivas nuevas; `npm run licenses` lo comprueba | ✅ |
| Privacidad | Los avisos push no llevan contenido. Los correos solo llevan los datos del evento. Los enlaces de Maps solo envían la dirección pública de la librería. | ✅ |
| Context API, no Redux | `AuthContext` amplía su usuario con `email_verified`; los ajustes de avisos viven en un hook | ✅ |

**Resultado antes de la fase 0**: PASA, con la justificación de Complexity Tracking.

**Resultado después de la fase 1**: PASA. El diseño no añade violaciones nuevas.

## Project Structure

### Documentation (this feature)

```text
specs/003-bookia-v3/
├── spec.md
├── plan.md              # Este archivo
├── research.md          # V3-R1 a V3-R13 (V3-R6, retirada)
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── rest-api.md
│   └── ui-routes.md
├── checklists/
│   └── requirements.md
└── tasks.md             # Lo genera speckit-tasks
```

### Source Code (repository root)

```text
backend/src/
├── config/env.js                    # Variables nuevas: MAIL_*, BREVO_API_KEY, APP_BASE_URL, VAPID_*
├── models/                          # AccountToken, PushSubscription, OutboundMessage; cambios en User, Review, Book y Reservation
├── controllers/                     # adminUsersController, passwordResetController, emailVerificationController,
│                                    # notificationSettingsController, coversController
├── routes/                          # adminUsersRoutes, coversRoutes y cambios en authRoutes, profileRoutes y adminRoutes
├── middlewares/                     # requireVerifiedEmail, verifyOrigin, securityHeaders y serveSpa
├── security/                        # requestContext (AsyncLocalStorage y runAsSystem) y ownerPolicy (plugin)
├── services/
│   ├── userAdminService.js          # Desactivar, reactivar y roles en transacción (V3-R1)
│   ├── accountTokenService.js       # Enlaces de un solo uso (V3-R5)
│   ├── outboundService.js           # Encolar desde notify (V3-R3)
│   ├── mail/                        # mailService (adaptador), brevoTransport, templates
│   ├── push/                        # vapid (JWT ES256), pushSender
│   └── coverStorage.js              # GridFS y saneado de imágenes (V3-R7)
├── utils/imageSignature.js          # Firma, dimensiones y retirada de metadatos
├── jobs/                            # sendOutboundMessages, purgeDeletedReviews, purgeOrphanCovers
└── scripts/                         # migrateV3.js, demoPurge.js, vapidKeys.js

frontend/
├── public/sw.js                     # Service worker de push
└── src/
    ├── pages/                       # ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage,
    │                                # admin/AdminUsersPage, admin/RemovedReviewsPage
    ├── components/                  # CoverInput, EmailVerificationNotice, NotificationSettings,
    │                                # MapLinks, UserCard (móvil)
    ├── hooks/                       # useNotificationSettings, usePushSubscription
    ├── services/                    # adminUsersService, accountService, coversService
    └── utils/                           # resizeImage (canvas), mapsLinks
```

**Structure Decision**: se mantiene el monorepo de V2 (`backend/` + `frontend/`) y sus carpetas obligatorias. Las integraciones externas se aíslan en subcarpetas de `services/` para poder sustituirlas en las pruebas.

## Orden de implementación (módulos)

Sigue el orden de las historias que fijó el usuario. Cada módulo termina con lint, pruebas, build y revisión en el navegador, y se presenta antes de seguir, como en V2.

| Módulo | Historias | Contenido | Depende de |
|---|---|---|---|
| **N1** | 1 | Gestión de usuarios: desactivar y reactivar con impacto, último administrador, página `/admin/users` | — |
| **N2** | 2 | Infraestructura de correo y push, cola con reintentos, ajustes de avisos en el perfil, *service worker* | — |
| **N3** | 3 | Enlaces de un solo uso, recuperación, verificación, bloqueo de acciones y migración `migrate:v3` | N2 |
| ~~N4~~ | ~~4~~ | Retirado el 2026-12-02: inicio de sesión con Google | — |
| **N5** | 5 | Portadas subidas: GridFS, validación, `CoverInput`, purga de huérfanas | — |
| **N6** | 6 | Nombrar y retirar administradores | N1 |
| **N7** | 7 | Estados `removed` y `deleted` restaurables, páginas y purga a los 30 días | — |
| **N8** | 8 | Enlaces a Google Maps | — |
| **N9** | 9 | `demo:purge`, portadas pendientes y `tasks.md` de V1 | N5 |
| **N10** | 10 | Regla de propiedad en todas las colecciones con dueño, CORS y `verifyOrigin`, cabeceras, Express sirviendo la SPA, guía de permisos de Atlas y cierre de V3 (licencias, cobertura y validación) | Todos |

**Escrituras en Atlas** (con autorización expresa, simulación y copia previas):

- `migrate:v3`, antes de desplegar N3.
- `demo:purge`, en N9.
- Las portadas de los 10 libros, en N9.

**Cambios en la cuenta de Atlas** (los hace el usuario con una guía, en N10): usuario de base de datos con permisos mínimos, usuario aparte para migraciones y lista de direcciones IP.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Brevo no permite enviar con un remitente sin dominio propio | El adaptador permite cambiar a Resend con un dominio (≈ US$12 al año) sin tocar el resto |
| Correos de Bookia en spam sin dominio autenticado | Recomendar un dominio con SPF, DKIM y DMARC al desplegar; los avisos internos siguen funcionando |
| Implementación propia de VAPID | Prueba con un vector conocido (firma ES256 verificable) y prueba de extremo a extremo con Chrome |
| El *service worker* no puede pedir la notificación (sin conexión) | Muestra un aviso genérico; el aviso interno y el correo siguen llegando |
| Retirar las 4 librerías de demostración deja el catálogo sin existencias | La simulación de `demo:purge` lo muestra y el usuario decide (`--keep-stores`) |
| La regla de propiedad bloquea una operación legítima entre dueños | Se activa colección a colección con las pruebas de V2 como red; las operaciones internas se declaran con `runAsSystem` |
| La regla se toma por una RLS real de la base | Documentado en V3-R11: no protege de quien tenga la cadena de conexión; de eso protegen los permisos mínimos y la lista de IP |
| Una cabecera rompe la página (CSP, *service worker*) | Recorrido en el navegador con el build de producción antes de cerrar N10 |
| GridFS ocupa espacio en Atlas M0 (512 MB) | Portadas reducidas a unos 100 kB en el navegador; límite de 5 MB solo como tope de seguridad |

## Complexity Tracking

| Excepción | Por qué es necesaria | Alternativa más simple descartada porque |
|---|---|---|
| *Plugin* de propiedad con `AsyncLocalStorage` | Es la única forma de que el filtro se aplique aunque una consulta lo olvide, que es lo que pide la historia 10 | Los filtros a mano de V2 funcionan, pero dependen de que nadie los olvide; RLS real exige PostgreSQL, prohibido por el principio III |
| Implementar VAPID y el saneado de imágenes sin bibliotecas | La regla de licencias excluye `web-push` (MPL-2.0), `nodemailer` (MIT-0) y `sharp` (libvips LGPL). | `multer` sería admisible, pero añade una dependencia para recibir un archivo que cabe en un cuerpo binario; el código propio es corto y con pruebas específicas |
