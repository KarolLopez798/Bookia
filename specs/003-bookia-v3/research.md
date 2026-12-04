# Research: Bookia V3

**Feature**: [spec.md](./spec.md) · **Plan**: [plan.md](./plan.md) · **Fecha**: 2026-11-20

Las decisiones de V2 siguen vigentes (`specs/002-bookia-v2/research.md`, V2-R1 a V2-R21) salvo donde aquí se diga otra cosa. Numeración V3-R1 en adelante.

## Restricción de partida: licencias

La constitución (§ Licencias) solo admite dependencias directas MIT o Apache-2.0 (más `dotenv`). Consultado con `npm view` el 2026-11-20:

| Paquete habitual | Licencia | ¿Admitido? |
|---|---|---|
| `nodemailer` | MIT-0 | No como directa |
| `web-push` | MPL-2.0 | No |
| `sharp` | Apache-2.0, pero instala `@img/sharp-libvips-*` con LGPL-3.0-or-later | No (la transitiva llega a producción) |
| `multer`, `file-type` | MIT | Sí, pero no hacen falta (ver abajo) |

**Conclusión**: V3 no añade ninguna dependencia de npm. Correo, push y portadas se resuelven con `fetch`, `node:crypto` y el controlador de MongoDB que ya trae Mongoose.

## V3-R1 · Gestión de usuarios y sesiones

- **Decisión**: la desactivación y los cambios de rol incrementan `token_version`, igual que el cambio de contraseña de V2 (V2-R2). `authenticate` ya carga el usuario en cada petición y exige `status: 'active'`, así que el efecto es inmediato en la siguiente acción.
- **Desactivar** se ejecuta en una transacción (`runInTransaction`) que cancela las reservas activas del lector con el motivo nuevo `account_deactivated`, rechaza su solicitud de librería pendiente y, si es cuenta de librería, reutiliza `storeLifecycleService.suspend` (reglas D7). El impacto se calcula antes con una consulta de solo lectura, como `getBookDeletionImpact`.
- **Siempre un administrador activo** (FR-004, FR-024, SC-007): la desactivación o la retirada de rol de un administrador se hace dentro de una transacción que cuenta los administradores activos distintos del afectado; si el recuento es 0, aborta con `409 LAST_ADMIN`. Contar no basta: dos transacciones que cambian cuentas distintas no entran en conflicto y podrían dejar cero (*write skew*). Por eso cada una incrementa antes `admin_lock` en **todos** los administradores activos: la segunda choca, se reintenta y entonces ve el recuento correcto.
- **Librería de una cuenta desactivada**: no se puede activar mientras su propietario siga desactivado (`409 OWNER_DISABLED`), porque nadie respondería a sus reservas. Sus reservas ya aceptadas siguen vigentes (D7), pero la cuenta no puede confirmar recogidas: el diálogo lo avisa antes de desactivar.
- **Búsqueda**: expresión regular que ignora tildes sobre `name` y `email`, sin campo ni migración. Las cuentas son miles, no millones, y solo la usa el administrador.
- **Alternativas**: un documento de bloqueo aparte (otra colección para lo mismo), o una base relacional (principio III).

## V3-R2 · Envío de correo

- **Decisión**: un adaptador `mailService` con tres transportes elegidos por `MAIL_TRANSPORT`:
  - `brevo`: API HTTP de Brevo (`POST https://api.brevo.com/v3/smtp/email`) con `fetch` y la clave `BREVO_API_KEY`. Plan gratuito: 300 correos al día.
  - `console`: escribe el correo en el registro del servidor (desarrollo y `dev:memory`).
  - `memory`: guarda los correos en un array (pruebas).
- **Por qué Brevo**: permite empezar con un remitente verificado sin dominio propio; Resend exige un dominio verificado (3,000 correos al mes, 100 al día). Con un dominio propio conviene autenticarlo (SPF, DKIM y DMARC) para no acabar en spam; queda como recomendación de despliegue.
- **Riesgo**: que un remitente sin dominio sirva para enviar solo lo afirma una guía de terceros; se confirma al crear la cuenta. Si no sirve, el adaptador permite cambiar a Resend con un dominio sin tocar el resto.
- **Alternativas**: `nodemailer` + SMTP (licencia MIT-0, no admitida como directa); SDK de Brevo o Resend (dependencia innecesaria para una sola petición HTTP).

## V3-R3 · Cola de avisos externos

- **Decisión**: `notificationService.notify` (V2) crea además un documento `OutboundMessage` por canal activo del destinatario, en la misma transacción que la notificación interna. Un trabajo periódico (`jobs/sendOutboundMessages.js`, cada 30 s, como `expireReservations`) envía los pendientes, con hasta 5 intentos y espera creciente (1, 5, 15 y 60 minutos). Los correos de cuenta (recuperación y verificación) usan la misma cola pero con prioridad.
- **Por qué**: el fallo de Brevo o de un servicio push nunca deshace la reserva ni bloquea la respuesta (FR-008), y los reintentos sobreviven a un reinicio.
- **Alternativas**: enviar en línea tras la transacción (se pierde si el proceso cae); colas externas (Redis/BullMQ), excesivas para este volumen.

## V3-R4 · Notificaciones push del navegador

- **Decisión**: Web Push con VAPID y **mensajes sin contenido**. El servidor firma un JWT ES256 con `node:crypto` (clave privada VAPID en `VAPID_PRIVATE_KEY`) y hace un `POST` vacío al `endpoint` de la suscripción con `TTL` y la cabecera `Authorization: vapid t=…, k=…`. El *service worker* (`frontend/public/sw.js`), al recibir el evento `push`, pide `GET /api/notifications?unread=1&limit=1` con la cookie de sesión y muestra la notificación más reciente; si la petición falla, muestra «Tienes avisos nuevos en Bookia».
- **Por qué**: cifrar el contenido (RFC 8291) exige ECDH, HKDF y AES-GCM a mano o `web-push` (MPL-2.0). Sin contenido no hay nada que cifrar y el texto nunca sale de Bookia (FR-009). La especificación de Push API y las pruebas de la plataforma web admiten los mensajes vacíos.
- **Riesgos y límites**: si el navegador está sin conexión al recibir el aviso, se ve el mensaje genérico. En iPhone y iPad, Web Push solo funciona si el usuario añade Bookia a la pantalla de inicio; se explica en el perfil. Un `404` o `410` del servicio push elimina la suscripción.
- **Alternativas**: Firebase Cloud Messaging (dependencia y cuenta de Google adicional), push con contenido cifrado a mano (más código crítico de seguridad).

## V3-R5 · Recuperación de contraseña y verificación del correo

- **Decisión**: enlaces de un solo uso con un token aleatorio de 32 bytes (`crypto.randomBytes`), enviado en la URL y guardado solo como SHA-256 en la colección `AccountToken`, con propósito (`password_reset`, `email_verification`), caducidad (1 h y 24 h) y fecha de uso. Pedir un enlace nuevo invalida los anteriores del mismo propósito.
- **Respuesta idéntica** exista o no la cuenta (FR-010) y el mismo tiempo aproximado: el envío se encola siempre en segundo plano.
- **Límites**: `express-rate-limit` (ya instalado) por IP y, por correo, un máximo de 3 envíos por hora contando los tokens recientes.
- **Uso del enlace de recuperación**: cambia `password_hash`, incrementa `token_version` (cierra sesiones), reinicia `failed_login_attempts` y `locked_until`, y marca el correo como verificado (quien lo abrió controla el buzón).
- **Bloqueo por correo sin verificar** (FR-013): middleware `requireVerifiedEmail` en crear reserva, publicar reseña, reportar y enviar solicitud de librería; responde `403 EMAIL_NOT_VERIFIED`.
- **Cuentas existentes**: la migración `npm run migrate:v3` les fija `email_verified_at = created_at` (supuesto de la especificación).

## V3-R6 · Retirada

Era el inicio de sesión con Google. El usuario lo dejó fuera de V3 el 2026-12-02, al revisar el plan. Consecuencias: `password_hash` sigue siendo obligatorio, no hacen falta credenciales de Google Cloud y todas las cookies siguen siendo `SameSite=Strict`.

## V3-R7 · Portadas subidas

- **Almacenamiento**: GridFS de MongoDB (`mongoose.mongo.GridFSBucket`, bucket `covers`), sin servicios nuevos. Una portada optimizada pesa unos 60–120 kB: 300 portadas ocupan unos 30 MB de los 512 MB de Atlas M0. Se sirve en `GET /api/covers/:id` con `Cache-Control: public, max-age=31536000, immutable` (el id cambia con cada subida), así que la CSP `img-src 'self'` ya la admite.
- **Subida**: el navegador reduce la imagen a un máximo de 600 × 900 px y la recodifica en WebP (o JPEG si el navegador no codifica WebP) con `<canvas>`; esa recodificación elimina los metadatos. Se envía como cuerpo binario (`express.raw`, límite 5 MB) con su `Content-Type`; no hace falta `multer`.
- **Validación en el servidor** (FR-020): tipo declarado y firma real del archivo (JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF….WEBP`), tamaño ≤ 5 MB y dimensiones leídas de la cabecera (entre 100 y 4000 px). Como un cliente puede saltarse el navegador, el servidor elimina también los bloques de metadatos (JPEG APP1/APP13, PNG `tEXt`/`zTXt`/`iTXt`/`eXIf`, WebP `EXIF`/`XMP`).
- **Ciclo de vida**: `Book.cover_file_id` coexiste con `cover_url`; al guardar uno se borra el otro. Sustituir o eliminar el libro borra el archivo anterior en la misma operación. Las subidas de una librería para un título propuesto quedan huérfanas si no se usan, y un trabajo las borra a las 24 h.
- **Por qué no redimensionar en el servidor**: `sharp` arrastra libvips con LGPL; redimensionar a mano en JavaScript es lento y complejo.
- **Alternativas**: DigitalOcean Spaces (US$5 al mes y SDK de AWS), disco local (App Platform lo borra en cada despliegue).

## V3-R8 · Restauración de reseñas

- **Decisión**: `Review.status` pasa a `visible | hidden | removed | deleted`. La eliminación por moderación deja de borrar el documento: pasa a `removed`, con `removed_at` y `removed_by`, conservando el texto (cambia D10). El borrado del autor marca `deleted` con `deleted_at` y conserva el texto 30 días; el trabajo diario `purgeDeletedReviews` vacía `comment` después (FR-028).
- **Recalculo**: `ratingService` ya cuenta solo `visible`; restaurar llama al mismo recálculo de V2 (FR-042 a FR-046) dentro de la transacción.
- **Reglas**: solo el administrador restaura `removed`; solo el autor recupera `deleted` dentro del plazo; no se restaura si el libro ya no existe (el borrado en cascada elimina sus reseñas).

## V3-R9 · Enlaces a Google Maps

- **Decisión**: URLs oficiales de Google Maps, sin clave: `https://www.google.com/maps/search/?api=1&query=<dirección>` y `https://www.google.com/maps/dir/?api=1&destination=<dirección>`, con la dirección codificada con `encodeURIComponent` y completada con «, Huauchinango, Puebla, México» si no menciona la ciudad. En el móvil, Google Maps abre la aplicación si está instalada.
- **Por qué**: es la opción elegida por el usuario (solo enlace); no requiere cuenta ni facturación y no envía datos del lector.
- **Alternativas**: Maps Embed API (clave y facturación), geocodificación para validar direcciones (coste y clave).

## V3-R10 · Limpieza de datos

- **Qué es «de demostración»**: el catálogo de la base real también salió de `seed:demo`, pero son libros reales (títulos y autores existentes; 288 de ellos con ISBN de ejemplo `9790…`) y **se conservan**. Son de demostración, por su origen en `demoData.js` y `demoAccounts.js`:
  - las 4 librerías: «Librería Demo Centro», «Librería Demo Mercado», «Papelería y Libros Demo» y «Kiosco Cultural Demo», con su inventario;
  - los 2 libros ficticios «… (edición de demostración)» y su autor «Autoría Local (demostración)»;
  - las cuentas `*.demo@bookia.test`, si existen en la base real.
- **Consecuencia que decide el usuario**: las 4 librerías son las únicas de la base real. Retirarlas deja todo el catálogo sin existencias hasta que se registren librerías reales con la solicitud de V2. La simulación del script mostrará el impacto exacto, y el usuario elegirá entonces si retira también las librerías o solo los libros y las cuentas.
- **Decisión técnica**: script `npm run demo:purge` con el patrón de `migrate:v2` y `covers:fill`: simula por defecto, `-- --apply` escribe, `--force` en producción, `--keep-stores` conserva las librerías, y audita con `userId: null`. Borra con `cascadeService`, que elimina inventario, reservas, reseñas, favoritos y notificaciones relacionados. Antes, copia de la base con `atlasTools copy` a `bookia_respaldo_v3`.
- **Cambio del 2026-12-04**: el usuario decide dar a las 4 librerías el nombre y los datos públicos de librerías reales (`npm run stores:rename`). Su inventario sigue siendo de ejemplo. Por eso `demo:purge` las conserva por defecto y la opción pasa a ser `--with-stores`, que las retira.
- **Portadas pendientes**: los 10 libros reales sin portada se completan con la subida de la historia 5 o con una URL, revisadas por el usuario.
- **Documentación**: en `specs/001-book-catalog-stores/tasks.md` se marca cada tarea resuelta por V2 con la referencia (`→ V2 T0xx`) y las descartadas con la decisión (`→ descartada, V2 D16`).
- **Toda escritura en Atlas** requiere la autorización expresa del usuario en el momento (FR-033).

## V3-R11 · Seguridad a nivel de fila

- **Punto de partida**: MongoDB controla el acceso por colección, no por documento, y no tiene RLS. Además, Bookia se conecta con una sola cuenta para todos los usuarios, así que la base no sabe quién pregunta. Cambiar a PostgreSQL está prohibido por el principio III y obligaría a rehacer el backend.
- **Decisión, capa 1 (aplicación)**: un *plugin* de Mongoose, `ownerPolicy`, añade el filtro de dueño a cada operación. La identidad viaja en un `AsyncLocalStorage` de `node:async_hooks`, sin pasarla a mano:
  - `app.js` abre un contexto `anonymous` por petición; `authenticate` y `optionalAuthenticate` lo elevan a `user` o `admin`, y `loadOwnStore` añade la librería.
  - El *plugin* intercepta `find*`, `count*`, `distinct`, `update*`, `replace*`, `delete*`, `findOneAnd*` y `aggregate`, y combina el filtro con `$and`, de modo que un filtro del código nunca puede ampliar el permiso. Al crear, comprueba que el dueño del documento es el del contexto.
  - Dentro de una petición, sin identidad válida se deniega. Fuera de una petición (trabajos, scripts, siembra) no hay contexto y se actúa como sistema.
  - `runAsSystem(motivo, fn)` declara las operaciones entre dueños: notificar a otra persona, transiciones de reserva, recálculos y cascadas. Una prueba compara sus usos con una lista aprobada, para que añadir uno exija revisarlo.
- **Decisión, capa 2 (base de datos)**: un rol propio en Atlas para la aplicación, con lectura y escritura solo en la base `bookia`, y en `audit_logs` solo consultar e insertar. El registro pasa a ser inmutable también para la base. Migraciones y copias usan otra cuenta, que no vive en el servidor. Se limita la lista de direcciones IP de Atlas. Son cambios en la cuenta de Atlas del usuario: se documentan paso a paso y los hace él. **Por confirmar** al aplicarlo: que el plan M0 permite roles propios; si no, se usa `readWrite` limitado a la base.
- **Límites que hay que conocer**: la capa 1 la aplica el código de Bookia. Quien tenga la cadena de conexión o use el controlador nativo (`Model.collection`) no pasa por ella, al contrario que con RLS de PostgreSQL. Por eso una regla de ESLint prohíbe `.collection` fuera de `scripts/` y `coverStorage.js`.
- **Rendimiento**: los índices de V2 ya empiezan por `user_id` o `store_id`; `performance.test.js` comprueba que se siguen usando.
- **Alternativas**: vistas de MongoDB con `$$USER_ROLES` (exigen un usuario de base de datos por persona), `$redact` en cada consulta (hay que acordarse de ponerlo, justo lo que se quiere evitar), o seguir solo con los filtros a mano de V2.

## V3-R12 · CORS y origen de las peticiones

- **Punto de partida**: V2 solo activa `cors` si existe `CORS_ORIGIN`, con un único valor. Sin ella, los navegadores ya impiden leer la API desde otro sitio, pero la petición se ejecuta igualmente; la cookie `SameSite=Strict` es hoy lo que evita el daño.
- **Decisión**: una lista única de orígenes, `ALLOWED_ORIGINS` = origen de `APP_BASE_URL` más los de `CORS_ORIGIN` separados por comas. Se comparan exactamente (esquema, dominio y puerto), sin comodines, sin `null` y con `Vary: Origin`. En desarrollo, `http://localhost:5173` por defecto.
- **En producción**, `env.js` exige `APP_BASE_URL` con https: sin él, el servidor no arranca.
- **Escrituras**: un *middleware* `verifyOrigin` responde `403 ORIGIN_NOT_ALLOWED` a `POST`, `PUT`, `PATCH` y `DELETE` cuya cabecera `Origin` no esté en la lista, o cuyo `Sec-Fetch-Site` sea `cross-site` si falta `Origin`. Va antes de leer el cuerpo. Es una segunda defensa contra CSRF junto a la cookie `Strict`.
- **Peticiones sin `Origin`** (monitorización, pruebas, `curl`): se aceptan; siguen sujetas a sesión y roles.

## V3-R13 · Cabeceras de seguridad

- **Punto de partida**: la API ya envía las de `helmet`. La página, no: lleva la CSP en una etiqueta `<meta>`, que no admite `frame-ancestors`, y las demás cabeceras dependen del alojamiento. Los sitios estáticos de DigitalOcean App Platform, según la respuesta de su comunidad y varias peticiones abiertas, no permiten cabeceras propias; los servicios, sí.
- **Decisión**: en producción, **Express sirve también la SPA compilada** (`frontend/dist`), con la misma configuración de `helmet` que la API. Sigue siendo React puro con Vite, sin SSR (principio de «Decisiones descartadas»): Express solo entrega archivos. Ventajas: cabeceras completas, un único origen, la cookie `Strict` funciona sin reglas de enrutado y hay un componente menos que pagar.
- **Cabeceras**: `Content-Security-Policy` (la de V2 más `frame-ancestors 'none'` y `worker-src 'self'` para el *service worker*), `Strict-Transport-Security` de un año, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` (los enlaces de recuperación llevan el token en la URL), `Permissions-Policy` sin cámara, micrófono, ubicación ni pagos, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy: same-origin`. La API añade `Cache-Control: no-store`, salvo en `GET /covers/:id`.
- **Archivos**: los de `assets/` llevan huella en el nombre y se guardan un año; `index.html` y `sw.js`, `no-cache`. Una ruta desconocida fuera de `/api` devuelve `index.html`.
- **Comprobación**: pruebas de integración de cada cabecera, un recorrido en el navegador sin errores de CSP y un analizador público cuando la app esté publicada.
- **Alternativas**: mantener el sitio estático y poner Cloudflare delante (otro servicio que administrar), o Nginx en un contenedor (otro componente de pago).

## V3-R14 · Publicación en Vercel (2026-12-04)

- **Decisión del usuario**: publicar en Vercel (plan gratuito, uso no comercial) para la presentación, en lugar de DigitalOcean. El servidor propio de V3-R13 sigue funcionando sin cambios.
- **Cómo**: `vercel.json` sirve `frontend/dist` y envía `/api/*` a una sola función, `api/index.js`, que reutiliza la misma aplicación de Express. Las cabeceras de la página están en `vercel.json`, y una prueba exige que coincidan con las de la API. La ruta viaja también en `__path`, porque la documentación no dice si la función recibe la dirección original.
- **Sin proceso siempre encendido**: los avisos externos se envían con `waitUntil` después de cada petición que cambia algo; las lecturas los repasan como mucho cada 30 s. Un *cron* diario (el máximo del plan) hace el resto, protegido con `CRON_SECRET`. Las reservas ya se vencían al leerlas (V2-R8).
- **`waitUntil` sin dependencia**: se toma del contexto global que usa por dentro `@vercel/functions`. No está documentado: si Vercel lo cambiara, los avisos podrían retrasarse hasta la siguiente visita, pero no perderse, porque la cola está en la base.
- **Conexión**: se abre con la primera petición, se reutiliza y abre 10 conexiones como máximo por copia (Atlas M0 admite 500).
- **Lo que se acepta**: Atlas abierto a cualquier IP (de ahí el usuario de permisos mínimos), límites por IP en la memoria de cada copia y 4,5 MB por petición.

## Costes mensuales de V3

| Servicio | Plan | Coste |
|---|---|---|
| Brevo (correo) | Gratuito, 300 al día | US$0 |
| Web Push (navegadores) | Servicios push de Google, Mozilla y Apple | US$0 |
| Google Maps | Enlaces sin clave | US$0 |
| Portadas | GridFS en la base actual | US$0 (consume almacenamiento de Atlas M0) |
| Dominio propio (recomendado para el correo) | Anual | ≈ US$12 al año |

Con V3-R13 desaparece el sitio estático, calculado a US$3 al mes en `Costos_MVP_Bookia.xlsx`: el hosting baja de US$8 a US$5 al mes antes de IVA.
