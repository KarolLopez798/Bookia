# Bookia

> Aplicacion web/movil en la cual podremos visualizar los libros y librerias disponibles en tu localidad, fomentando la lectura sin necesidad de tener la incertidumbre de si encontraras lo que buscabas

Aplicación web para consultar libros y saber en qué librerías de Huauchinango, Puebla, están disponibles, reservarlos y recogerlos en la tienda. Este repositorio es un monorepo con workspaces de npm:

- `backend/`: API REST con Node.js, Express 5, Mongoose 8 y MongoDB Atlas.
- `frontend/`: SPA con React 19, Vite 8, React Router 7 (modo *data*) y Tailwind CSS 4, con iconos Phosphor.

**Bookia V3** incluye:

- **Catálogo público**: búsqueda sin tildes por título o autor, filtros por categoría, autor, disponibilidad y precio, y ficha con la oferta de cada librería.
- **Cuentas**: registro, bloqueo tras 5 intentos fallidos, perfil, cambio de contraseña (que cierra las demás sesiones), recuperación por correo y confirmación de la dirección, necesaria para reservar, reseñar, reportar y solicitar una librería.
- **Librerías**: un lector solicita una cuenta de librería y el administrador la aprueba o la rechaza con un motivo. La librería gestiona su inventario (stock de hasta 50 unidades por oferta, precio propio y ficha local), propone libros nuevos con detección de duplicados y atiende sus reservas.
- **Reservas**: el lector reserva, la librería acepta o rechaza, el lector recoge en un plazo y las reservas sin respuesta o sin recoger vencen solas.
- **Comunidad**: favoritos, reseñas con calificación (cuenta la más reciente de cada lector; una borrada se puede recuperar durante 30 días) y reportes de reseñas.
- **Rankings**: Populares (por favoritos) y Mejor calificados (con reseñas de al menos 5 lectores).
- **Notificaciones** internas en la campana de la cabecera y, si la persona quiere, por correo y en el navegador (push).
- **Administración**: solicitudes, librerías (suspender, reactivar, asignar y retirar), catálogo, revisión de precios de más de $3,000.00, moderación y restauración de reseñas, secciones Reseñas y Populares, gestión de usuarios (desactivar, reactivar y nombrar administradores) y registro de acciones.
- **Portadas** subidas como archivo o enlazadas, y **enlaces a Google Maps** en cada librería.
- **Seguridad**: cada consulta se limita a los datos de quien la hace, la API solo acepta escrituras de la propia aplicación y la página lleva cabeceras de seguridad (ver § 6).

Documentación:

- V3: especificación, investigación, contratos y tareas en [`specs/003-bookia-v3/`](specs/003-bookia-v3/). Describe los cambios sobre V2.
- Especificación, modelo de datos, contratos y tareas de V2: [`specs/002-bookia-v2/`](specs/002-bookia-v2/). La validación de cierre está en [`checklists/validation.md`](specs/002-bookia-v2/checklists/validation.md).
- MVP de V1 (histórico): [`specs/001-book-catalog-stores/`](specs/001-book-catalog-stores/).
- Reglas del proyecto: [`.specify/memory/constitution.md`](.specify/memory/constitution.md) (versión 1.0.2).

## Requisitos

- Node.js 24 LTS y npm 11.
- Un clúster de MongoDB Atlas. El nivel gratuito M0 sirve: es un *replica set*, que es lo que necesitan las transacciones (reservas, auditoría y cascadas).

## 1. Configurar MongoDB Atlas

Estos pasos se hacen a mano en <https://cloud.mongodb.com>:

1. **Crea un clúster**: *Create* → plan **M0 (Free)**. Elige un proveedor y una región cercana (por ejemplo, AWS `us-east-1`).
2. **Crea un usuario de base de datos** en *Security → Database Access → Add New Database User*:
   - Método: *Password*. Usa una contraseña larga generada por Atlas.
   - Rol: para empezar, *Specific Privileges* → `readWrite` sobre la base de datos `bookia`. Antes de publicar la aplicación, sustitúyelo por el usuario de permisos mínimos de § 6.
3. **Autoriza tu IP** en *Security → Network Access → Add IP Address → Add Current IP Address*. Si tu IP cambia (por ejemplo, en una red doméstica), tendrás que actualizarla. Evita `0.0.0.0/0` salvo para pruebas puntuales.
4. **Copia la cadena de conexión** en *Database → Connect → Drivers → Node.js*. Tiene esta forma:
   `mongodb+srv://<usuario>:<contraseña>@<cluster>.xxxxx.mongodb.net/?retryWrites=true&w=majority&appName=...`
   Añade el nombre de la base de datos (`/bookia`) justo antes del `?`.

## 2. Variables de entorno

```powershell
Copy-Item backend/.env.example backend/.env
```

Edita `backend/.env`. `.gitignore` excluye este archivo: **no lo subas nunca al repositorio**. Solo se versiona `.env.example`, que no lleva valores reales.

| Variable | Obligatoria | Descripción |
|----------|-------------|-------------|
| `MONGODB_URI` | Sí | Cadena de conexión de Atlas con `/bookia`. Si la contraseña contiene `@ : / ? # [ ]`, codifícalos en la URL (por ejemplo, `@` → `%40`). |
| `JWT_SECRET` | Sí | Al menos 32 caracteres aleatorios. Genéralo con `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Para el seed | Administrador inicial que crea `npm run seed`. La contraseña necesita al menos 8 caracteres con letras y números. |
| `DEMO_PASSWORD` | No | Contraseña de las cuentas de demostración de `npm run seed:demo` (ver más abajo). Vacía, no se crea ninguna cuenta. Solo para desarrollo. |
| `CURRENCY` | No | `MXN` por defecto. Los precios se guardan en centavos enteros. |
| `PORT` | No | `3000` por defecto. |
| `BCRYPT_ROUNDS` | No | `12` por defecto; el mínimo es 10. |
| `APP_BASE_URL` | En producción | Dirección pública de Bookia, por ejemplo `https://bookia.mx`. Va en los enlaces de los correos y es el único origen desde el que la API acepta escrituras del navegador. En producción debe ser https: sin ella, el servidor no arranca. En desarrollo, `http://localhost:5173`. |
| `CORS_ORIGIN` | No | Otros orígenes permitidos, separados por comas y sin ruta (`https://otra.mx`). Vacía, solo el de `APP_BASE_URL`. |
| `MAIL_TRANSPORT` | No | `brevo` envía los correos; `console` los escribe en la terminal (por defecto en desarrollo); `none` los desactiva (por defecto en producción), y entonces no se exige confirmar el correo. |
| `BREVO_API_KEY`, `MAIL_FROM` | Con `brevo` | Clave de la API de Brevo y remitente verificado allí. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Para push | Las dos claves se generan con `npm run vapid:keys`; el sujeto es un contacto, como `mailto:tu-correo@ejemplo.com`. Sin ellas no hay avisos en el navegador. |
| `CRON_SECRET` | En Vercel | Clave del repaso diario (§ 6). Vacía, esa ruta no existe. |
| `OUTBOUND_INTERVAL_MS` | No | Cada cuánto se envían los avisos externos pendientes; 30 000 ms por defecto. |
| `AUTH_RATE_LIMIT_MAX` | No | Peticiones a `/api/auth/*` por IP cada 15 minutos (20 por defecto). |
| `MAX_ACTIVE_RESERVATIONS` | No | Reservas activas (pendientes o aceptadas) por lector; 5 por defecto. |
| `PENDING_TTL_DAYS` | No | Días que una solicitud de reserva espera la respuesta de la librería antes de vencer; 7 por defecto. |
| `DEFAULT_PICKUP_DAYS` | No | Plazo de recogida de las librerías nuevas, de 1 a 14 días; 3 por defecto. `PICKUP_TTL_DAYS`, de V1, se acepta como alias. |
| `EXPIRATION_INTERVAL_MS` | No | Cada cuánto se buscan reservas vencidas; 60 000 ms por defecto. |
| `MIN_TOP_RATED_USERS` | No | Lectores distintos para entrar en Mejor calificados. La especificación fija 5 (FR-046): cambiarlo se aparta de ella. |
| `NOTIFICATION_POLL_MS` | No | Cada cuánto consulta la interfaz las notificaciones nuevas; 60 000 ms por defecto (mínimo 10 000). |
| `COVER_HOSTS` | No | Dominios desde los que se admiten portadas, separados por comas (`covers.openlibrary.org` por defecto). La API rechaza cualquier otro dominio, y la misma lista va en la *Content Security Policy* que envía el servidor, junto con los dominios a los que redirigen (Open Library sirve sus portadas desde `archive.org`; ver `COVER_REDIRECT_HOSTS` en `backend/src/utils/contentSecurityPolicy.js`). Si añades un dominio que redirige a otro, añade también su destino ahí. Si cambias la lista, reinicia la API. |

Si falta una variable obligatoria o tiene un formato incorrecto, la API no arranca y explica qué falta.

## 3. Instalar y ejecutar

Desde la carpeta `bookia/`:

```powershell
npm install          # instala las dependencias de todos los workspaces
npm run db:check     # comprueba la conexión con Atlas, el replica set y las colecciones
npm run seed         # crea los índices, los 20 géneros y el administrador inicial
npm run seed:demo    # opcional: 300 libros, 4 librerías de demostración y, con DEMO_PASSWORD, cuentas demo
npm run dev          # API en http://localhost:3000/api y SPA en http://localhost:5173
```

`npm run dev` arranca a la vez la API y la SPA con `concurrently`; las dos se recargan al guardar. Si prefieres dos terminales, usa `npm run dev:api` y `npm run dev:web`. La SPA envía `/api` a la API a través del proxy de Vite, así que la cookie de sesión funciona sin configurar CORS. Abre la SPA en `http://localhost:5173`, no en `127.0.0.1`: la API rechaza las escrituras desde cualquier otro origen.

- `npm run seed` también sincroniza los índices: ejecútalo después de actualizar el código para crear los índices nuevos (por ejemplo, los de rendimiento de M7).
- Los dos seeds son **idempotentes**: buscan cada registro por su clave natural (slug, ISBN, nombre…) y solo crean lo que falta, así que puedes repetirlos sin duplicar nada.
- `seed:demo` carga **datos de demostración** y se niega a ejecutarse con `NODE_ENV=production`.
  - Las 4 librerías son **reales** (nombre, dirección, horario y teléfono públicos), pero su inventario y sus precios son de ejemplo; el pie de la aplicación lo avisa. En una base sembrada antes con las librerías ficticias, `npm run stores:rename` las actualiza sin perder su inventario: simula por defecto y `-- --apply` escribe.
  - Los títulos, autores y años de los libros son reales, pero el ISBN de los 288 libros del catálogo ampliado (`backend/src/scripts/demoCatalog*.js`) **es de ejemplo**: usa el prefijo 979-0, reservado a partituras, para que no coincida con ninguna edición real. Los precios y el inventario también son de ejemplo.
  - Con `DEMO_PASSWORD`, crea tres cuentas con esa contraseña: `lectora.demo@bookia.test` (lectora), `libreria.demo@bookia.test` (propietaria de «Librería Diamante») y `solicitante.demo@bookia.test` (lector con una solicitud de librería pendiente), y algunos favoritos y reseñas de ejemplo. Una cuenta con esos correos y otro rol no se toca ni se usa.

### Probar sin Atlas: `npm run dev:memory`

Arranca un *replica set* de MongoDB **en memoria**, ejecuta `seed` y `seed:demo` y levanta la API y la SPA. No toca Atlas ni usa tus credenciales: fija sus propios `MONGODB_URI`, `JWT_SECRET`, `ADMIN_*` y `DEMO_PASSWORD` con valores de prueba generados al arrancar, que imprime en la terminal junto con las cuentas de prueba. Los datos desaparecen al pararlo con Ctrl+C. Es el entorno con el que se validó M7.

### Roles

| Rol | Cómo se obtiene | Qué puede hacer |
|---|---|---|
| Visitante | Sin sesión | Catálogo, fichas, rankings y reseñas |
| Lector (`user`) | Registro en `/register` | Además: favoritos, reservas, reseñas, reportes, notificaciones y solicitar una cuenta de librería |
| Librería (`store`) | El administrador aprueba su solicitud | «Mi librería»: inventario, propuesta de libros, reservas y ajustes. Suspendida, solo puede confirmar recogidas |
| Administrador (`admin`) | El primero, con `npm run seed` y `ADMIN_*`; los demás los nombra otro administrador en *Usuarios* | Panel de administración completo. No reserva ni reseña |

### Migración de una base de V1

`npm run migrate:v2` adapta los datos de V1 al modelo de V2 (data-model.md § Migración). Por defecto **solo simula** y muestra qué cambiaría; `npm run migrate:v2 -- --apply` escribe y `-- --rollback` deshace los pasos reversibles. Ejecútala primero sobre una copia aislada (por ejemplo, una base `bookia_v2_dev` con los datos de V1 copiados con `mongodump` y `mongorestore`), como explica [quickstart.md](specs/002-bookia-v2/quickstart.md). Después, `npm run seed` sincroniza los índices.

### Migración de V2 a V3

`npm run migrate:v3` crea los índices nuevos y da por confirmado el correo de las cuentas que ya existían. Sin ella, esas cuentas no podrían reservar ni reseñar hasta confirmar su dirección. Por defecto **solo simula**; `-- --apply` escribe. Haz antes una copia de la base.

### Datos de demostración: `npm run demo:purge`

Retira los 2 libros ficticios, su autor, las cuentas `*.demo@bookia.test` y todo lo relacionado (reservas, reseñas, favoritos y avisos). Conserva los libros y las librerías reales. Por defecto **solo simula** y dice qué quedaría; `-- --apply` lo retira. `-- --with-stores` retira además las 4 librerías de `seed:demo`, cuyo inventario es de ejemplo: sin ninguna librería, el catálogo se muestra sin existencias. Haz antes una copia de la base.

### Portadas: `npm run covers:fill`

Busca en Open Library la portada de los libros que no tienen y la guarda en `cover_url`: primero por ISBN real, después por título y autor, y por último con una búsqueda libre que solo acepta resultados del mismo autor (recupera las traducciones, que Open Library suele tener con el título original). Por defecto **solo simula** y lista lo que encontró para cada libro; `npm run covers:fill -- --apply` lo guarda, con una entrada en `audit_logs` por libro, y nunca toca un libro que ya tenga portada, enlazada o subida. `-- --limit 20` revisa solo los 20 primeros. Vuelve a ejecutarlo cuando des de alta libros nuevos. Si una portada no te convence, cámbiala en **Editar libro**, donde también puedes subir una imagen propia.

Para generar la SPA de producción: `npm run build` (deja el resultado en `frontend/dist/`). En producción la sirve la propia API (ver § 6).

### Mensajes de `db:check`

| Mensaje | Causa probable |
|---------|----------------|
| `usuario o contraseña incorrectos` | El usuario de *Database Access* no coincide con `MONGODB_URI`, o la contraseña tiene caracteres sin codificar. |
| `no se resolvió el nombre del clúster` | El host está mal copiado o el DNS no resuelve registros SRV. Prueba con otra red o con la cadena estándar (sin `+srv`) que también ofrece Atlas. |
| `tiempo de espera agotado` | Tu IP no está en *Network Access* o el clúster está en pausa. |

## 4. Calidad

```powershell
npm run lint         # ESLint + Prettier
npm test             # Vitest con cobertura (umbral del 70 %) en backend y frontend
npm run licenses     # licencias de las dependencias contra la constitución
```

El flujo de GitHub Actions [`.github/workflows/ci.yml`](.github/workflows/ci.yml) ejecuta en cada push y pull request `npm ci`, el lint, las pruebas, `npm run licenses` y el build.

Las pruebas no usan Atlas:

- **Backend**: levantan un *replica set* en memoria con `mongodb-memory-server`, que descarga un binario de MongoDB la primera vez. Incluyen la tabla de autorización de todas las rutas y una prueba de rendimiento con 10 000 libros que comprueba con el *profiler* de MongoDB que ningún listado recorre una colección entera.
- **Frontend**: React Testing Library sobre jsdom, con los servicios de la API simulados.

`npm run licenses` exige MIT o Apache-2.0 en las dependencias directas (con la excepción de `dotenv`) y licencias permisivas en las transitivas; admite CC-BY-4.0 solo en paquetes de datos y MPL-2.0 solo en herramientas de compilación (`lightningcss`), y nunca en el árbol de producción.

## 5. Probar la API

La sesión viaja en la cookie `bookia_session`, que es `httpOnly`, `secure` y `sameSite=strict`. Los navegadores y curl aceptan cookies `secure` en `http://localhost`. Los ejemplos usan `curl.exe` en PowerShell; `cookies.txt` guarda la sesión entre peticiones. El contrato completo está en [`contracts/rest-api.md`](specs/002-bookia-v2/contracts/rest-api.md).

```powershell
# Iniciar sesión (los datos del .env o de una cuenta registrada)
curl.exe -c cookies.txt -H "Content-Type: application/json" `
  -d '{\"email\":\"admin@ejemplo.com\",\"password\":\"TuPassword123\"}' http://localhost:3000/api/auth/login
curl.exe -b cookies.txt http://localhost:3000/api/auth/me
```

### Consultas públicas (no requieren sesión)

| Operación | Petición |
|-----------|----------|
| Listar libros (20 por página) | `GET /api/books?page=1&limit=20` |
| Buscar por título o autor (sin tildes) | `GET /api/books?q=cien%20anos` |
| Filtros | `GET /api/books?genre=novela&available=true&min_price=10000&max_price=40000` |
| Ficha con la oferta de cada librería | `GET /api/books/<id>` |
| Reseñas de un libro | `GET /api/books/<id>/reviews` |
| Rankings | `GET /api/rankings/popular`, `GET /api/rankings/topRated` |
| Géneros / configuración | `GET /api/genres`, `GET /api/config` |

### Algunas operaciones con sesión

```powershell
# Lector: reservar un libro en una librería y consultar sus reservas
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -d '{\"book_id\":\"<bookId>\",\"store_id\":\"<storeId>\"}' http://localhost:3000/api/reservations
curl.exe -b cookies.txt http://localhost:3000/api/reservations/mine

# Librería: inventario propio (precios en centavos: 18900 = $189.00 MXN)
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -d '{\"book_id\":\"<bookId>\",\"stock\":5,\"store_price_cents\":18900}' http://localhost:3000/api/myStore/books
curl.exe -b cookies.txt -X POST http://localhost:3000/api/myStore/reservations/<reservationId>/accept

# Administrador: registro de acciones, filtrado por tipo de objeto
curl.exe -b cookies.txt "http://localhost:3000/api/auditLogs?entity_type=store"
```

En V2, las librerías ya no se crean con `POST /api/stores`: nacen al aprobar una solicitud, y su inventario lo gestiona la propia librería en `/api/myStore`. Cada acción relevante deja una entrada en `audit_logs`, que el administrador consulta en **Administración → Registro de acciones**. Los errores siguen siempre el formato `{"error": {"code", "message", "details?"}}`.

## 6. Publicar Bookia

La página y la API comparten siempre la misma dirección y las mismas cabeceras de seguridad. Haz antes el usuario de Atlas con permisos mínimos (más abajo).

### En Vercel (elegido para la presentación)

[`vercel.json`](vercel.json) ya lo configura todo: Vercel sirve la SPA compilada y [`api/index.js`](api/index.js) atiende toda la API como una función. El plan gratuito (Hobby) basta para un uso no comercial.

1. En Atlas, *Security → Network Access → Add IP Address → Allow access from anywhere* (`0.0.0.0/0`): las funciones no tienen una dirección fija. La base queda protegida por el usuario y su contraseña, así que usa el de permisos mínimos con una contraseña larga.
2. En <https://vercel.com>, entra con GitHub, *Add New → Project* e importa el repositorio. No cambies la configuración de compilación.
3. Añade estas variables de entorno, solo para *Production*:

   | Variable | Valor |
   |---|---|
   | `MONGODB_URI` | La del usuario `bookia-app`, con `/bookia` |
   | `JWT_SECRET` | Uno **nuevo**, distinto del de tu equipo (§ 2) |
   | `APP_BASE_URL` | La dirección del proyecto, `https://<nombre>.vercel.app`, sin barra final |
   | `MAIL_TRANSPORT`, `BREVO_API_KEY`, `MAIL_FROM` | `brevo` y los mismos datos que en tu equipo |
   | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Las mismas |
   | `CRON_SECRET` | Al menos 16 caracteres al azar: protege el repaso diario |

4. Pulsa *Deploy*. Si la dirección final no es la que pusiste en `APP_BASE_URL`, corrígela y vuelve a publicar: con otra, la API rechaza el inicio de sesión.
5. En Brevo, si tienes activado el bloqueo por *Authorized IPs*, desactívalo: las funciones cambian de dirección.

Cada push a `main` publica una versión nueva. Las versiones de prueba de otras ramas no pueden iniciar sesión, porque su dirección no está permitida.

Diferencias con un servidor siempre encendido:

- Los avisos por correo y push salen justo después de la petición que los provoca (`middlewares/deliverAfterResponse.js`). Los reintentos esperan a que alguien use Bookia.
- Una vez al día, hacia las 3:00 de la madrugada, `GET /api/cron/daily` vence reservas y hace la limpieza. Además, las reservas se comprueban siempre al consultarlas.
- Una petición no puede pasar de 4,5 MB. Las portadas se reducen en el navegador, así que no se nota.
- Los límites de peticiones por IP se cuentan en cada copia de la función, así que son menos estrictos. El bloqueo de una cuenta tras 5 fallos no cambia: está en la base.
- Si cambias `COVER_HOSTS`, cambia también la *Content Security Policy* de `vercel.json`. Una prueba compara sus cabeceras con las de la API.

### En un servidor propio (DigitalOcean, Render…)

Express entrega la API y la SPA compilada:

```powershell
npm ci
npm run build
npm start            # con NODE_ENV=production y las variables de § 2
```

- En un *Web Service* de DigitalOcean App Platform, usa `npm ci && npm run build` como orden de compilación y `npm start` como orden de arranque. La compilación necesita las dependencias de desarrollo.
- `NODE_ENV=production` y `APP_BASE_URL=https://…` son obligatorias. Guarda las claves como secretos cifrados del servicio, nunca en el repositorio.
- El servidor confía en un proxy delante (`trust proxy` = 1): de ahí saca la IP de cada visitante para los límites de peticiones.
- Ejecuta **una sola instancia**: los límites de peticiones se cuentan en la memoria del proceso.

Después de publicar, comprueba la dirección en un analizador de cabeceras, como <https://securityheaders.com>.

### Usuario de Atlas con permisos mínimos

MongoDB no tiene seguridad a nivel de fila. Bookia la aplica en el servidor (`backend/src/security/ownerPolicy.js`) y la completa con un usuario de base de datos que solo puede hacer lo que la aplicación necesita. Hazlo a mano en <https://cloud.mongodb.com>:

1. **Crea el rol** en *Security → Database Access → Custom Roles → Add New Custom Role*, con el nombre `bookiaApp` y estas acciones sobre la base `bookia`. Indica siempre la colección: un permiso sobre toda la base incluiría el registro de acciones.

   | Acciones | Colecciones |
   |---|---|
   | `find`, `insert`, `update`, `remove` | `account_tokens`, `authors`, `books`, `favorites`, `genres`, `notifications`, `outbound_messages`, `price_reviews`, `publishers`, `push_subscriptions`, `reservations`, `review_reports`, `reviews`, `store_applications`, `store_books`, `stores`, `users` |
   | `find`, `insert`, `update`, `remove`, `listIndexes`, `createIndex` | `covers.files`, `covers.chunks` |
   | `find`, `insert` | `audit_logs` (así el registro tampoco se puede cambiar ni borrar desde la base) |

2. **Crea el usuario** `bookia-app` en *Database Users*, con una contraseña larga generada por Atlas y solo el rol `bookiaApp`. Es el que va en `MONGODB_URI` del servidor publicado.
3. **Conserva otro usuario** con `readWrite` y `dbAdmin` sobre `bookia` para `npm run seed`, las migraciones, `demo:purge` y las copias. Úsalo solo desde tu equipo y no lo guardes en el servidor.
4. **Limita las direcciones** en *Security → Network Access*: la de tu equipo y la de salida del servidor. Quita `0.0.0.0/0` si está, salvo que publiques en Vercel, que la necesita. En App Platform, la dirección de salida fija es una opción de pago (*Dedicated Egress IP*); sin ella, la única protección de red es la contraseña del usuario.

Si tu plan de Atlas no ofrece *Custom Roles*, da al usuario de la aplicación `readWrite` solo sobre `bookia`. En ese caso, el registro de acciones lo protege la aplicación, pero no la base.

## Estructura del backend

```text
backend/src/
├── config/        # env.js (dotenv + validación) y db.js (conexión única)
├── models/        # Book, Store, StoreBook, StoreApplication, Reservation, Review, ReviewReport,
│                  # Favorite, Notification, PriceReview, User, AuditLog, Author, Publisher, Genre,
│                  # AccountToken, OutboundMessage y PushSubscription
├── controllers/   # lógica de cada recurso
├── routes/        # endpoints por recurso, montados en /api
├── middlewares/   # authenticate, requireRole, loadOwnStore, verifyOrigin, securityHeaders, serveSpa…
├── services/      # transacciones, auditoría, reservas, calificaciones, moderación, cascadas…
├── validators/    # esquemas zod de entrada
├── jobs/          # vencimiento de reservas, avisos externos, portadas sin usar y reseñas borradas
├── security/      # identidad de cada petición y reglas de propiedad de cada colección
├── utils/         # ISBN, búsqueda, paginación, serialización, CSP, cookie de sesión
└── scripts/       # seed, seed:demo, demo:purge, stores:rename, db:check, covers:fill, vapid:keys y migraciones
api/               # entrada de la API en Vercel (backend/src/serverless.js)
scripts/           # checkLicenses.js (npm run licenses) y devMemory.js (npm run dev:memory)
```

## Estructura del frontend

```text
frontend/
├── index.html        # lang="es" y precarga de las fuentes propias (Lora y Atkinson Hyperlegible Next)
├── vite.config.js    # plugins de React y Tailwind, proxy /api y Vitest
├── src/
│   ├── main.jsx      # AuthProvider + RouterProvider
│   ├── routes.jsx    # tabla de rutas (contracts/ui-routes.md)
│   ├── index.css     # Tailwind y el tema visual (colores, fuentes y tonos de género)
│   ├── components/   # cabecera, campana, tarjetas, filtros, diálogos, formularios…
│   ├── context/      # sesión y notificaciones
│   ├── hooks/        # datos de cada recurso, listas paginadas, configuración…
│   ├── pages/        # públicas y del lector; store/ (librería) y admin/ (administración)
│   ├── services/     # apiClient y un servicio por recurso de la API
│   └── utils/        # precios, fechas, formularios, etiquetas…
└── tests/            # pruebas de servicios, utilidades, hooks, componentes y páginas
```

## Estado

V2 está completa y V3 (gestión de usuarios, avisos externos, recuperación de contraseña, portadas subidas, administradores, restauración de reseñas, Google Maps, limpieza y seguridad) está implementada. Lo que falta depende de la cuenta de cada servicio y está en [`checklists/validation.md`](specs/003-bookia-v3/checklists/validation.md).
