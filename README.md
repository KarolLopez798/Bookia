# Bookia

> Aplicacion web/movil en la cual podremos visualizar los libros y librerias disponibles en tu localidad, fomentando la lectura sin necesidad de tener la incertidumbre de si encontraras lo que buscabas

Aplicación web para consultar libros y saber en qué librerías de Huauchinango, Puebla, están disponibles, reservarlos y recogerlos en la tienda. Este repositorio es un monorepo con workspaces de npm:

- `backend/`: API REST con Node.js, Express 5, Mongoose 8 y MongoDB Atlas.
- `frontend/`: SPA con React 19, Vite 8, React Router 7 (modo *data*) y Tailwind CSS 4, con iconos Phosphor.

**Bookia V2** incluye:

- **Catálogo público**: búsqueda sin tildes por título o autor, filtros por categoría, autor, disponibilidad y precio, y ficha con la oferta de cada librería.
- **Cuentas**: registro, bloqueo tras 5 intentos fallidos, perfil y cambio de contraseña (que cierra las demás sesiones).
- **Librerías**: un lector solicita una cuenta de librería y el administrador la aprueba o la rechaza con un motivo. La librería gestiona su inventario (stock de hasta 50 unidades por oferta, precio propio y ficha local), propone libros nuevos con detección de duplicados y atiende sus reservas.
- **Reservas**: el lector reserva, la librería acepta o rechaza, el lector recoge en un plazo y las reservas sin respuesta o sin recoger vencen solas.
- **Comunidad**: favoritos, reseñas con calificación (cuenta la más reciente de cada lector) y reportes de reseñas.
- **Rankings**: Populares (por favoritos) y Mejor calificados (con reseñas de al menos 5 lectores).
- **Notificaciones** internas en la campana de la cabecera.
- **Administración**: solicitudes, librerías (suspender, reactivar, asignar y retirar), catálogo, revisión de precios de más de $3,000.00, moderación de reseñas, secciones Reseñas y Populares, y registro de acciones.

Documentación:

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
   - Rol: *Read and write to any database*. También puedes limitarlo con *Specific Privileges* → `readWrite` sobre la base de datos `bookia`.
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
| `CORS_ORIGIN` | No | Solo si una SPA en otro origen consume la API. |
| `AUTH_RATE_LIMIT_MAX` | No | Peticiones a `/api/auth/*` por IP cada 15 minutos (20 por defecto). |
| `MAX_ACTIVE_RESERVATIONS` | No | Reservas activas (pendientes o aceptadas) por lector; 5 por defecto. |
| `PENDING_TTL_DAYS` | No | Días que una solicitud de reserva espera la respuesta de la librería antes de vencer; 7 por defecto. |
| `DEFAULT_PICKUP_DAYS` | No | Plazo de recogida de las librerías nuevas, de 1 a 14 días; 3 por defecto. `PICKUP_TTL_DAYS`, de V1, se acepta como alias. |
| `EXPIRATION_INTERVAL_MS` | No | Cada cuánto se buscan reservas vencidas; 60 000 ms por defecto. |
| `MIN_TOP_RATED_USERS` | No | Lectores distintos para entrar en Mejor calificados. La especificación fija 5 (FR-046): cambiarlo se aparta de ella. |
| `NOTIFICATION_POLL_MS` | No | Cada cuánto consulta la interfaz las notificaciones nuevas; 60 000 ms por defecto (mínimo 10 000). |
| `COVER_HOSTS` | No | Dominios desde los que se admiten portadas, separados por comas (`covers.openlibrary.org` por defecto). La API rechaza cualquier otro dominio, y `npm run build` usa la misma lista en la *Content Security Policy* de la SPA, junto con los dominios a los que redirigen (Open Library sirve sus portadas desde `archive.org`; ver `COVER_REDIRECT_HOSTS` en `backend/src/utils/contentSecurityPolicy.js`). Si añades un dominio que redirige a otro, añade también su destino ahí. Si cambias la lista, reinicia la API y vuelve a compilar la SPA. |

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

`npm run dev` arranca a la vez la API y la SPA con `concurrently`; las dos se recargan al guardar. Si prefieres dos terminales, usa `npm run dev:api` y `npm run dev:web`. La SPA envía `/api` a la API a través del proxy de Vite, así que la cookie de sesión funciona sin configurar CORS.

- `npm run seed` también sincroniza los índices: ejecútalo después de actualizar el código para crear los índices nuevos (por ejemplo, los de rendimiento de M7).
- Los dos seeds son **idempotentes**: buscan cada registro por su clave natural (slug, ISBN, nombre…) y solo crean lo que falta, así que puedes repetirlos sin duplicar nada.
- `seed:demo` carga **datos de demostración** y se niega a ejecutarse con `NODE_ENV=production`.
  - Las 4 librerías son **ficticias**: tienen nombres y direcciones de ejemplo. Bórralas antes de cargar los establecimientos reales.
  - Los títulos, autores y años de los libros son reales, pero el ISBN de los 288 libros del catálogo ampliado (`backend/src/scripts/demoCatalog*.js`) **es de ejemplo**: usa el prefijo 979-0, reservado a partituras, para que no coincida con ninguna edición real. Los precios y el inventario también son de ejemplo.
  - Con `DEMO_PASSWORD`, crea tres cuentas con esa contraseña: `lectora.demo@bookia.test` (lectora), `libreria.demo@bookia.test` (propietaria de «Librería Demo Centro») y `solicitante.demo@bookia.test` (lector con una solicitud de librería pendiente), y algunos favoritos y reseñas de ejemplo. Una cuenta con esos correos y otro rol no se toca ni se usa.

### Probar sin Atlas: `npm run dev:memory`

Arranca un *replica set* de MongoDB **en memoria**, ejecuta `seed` y `seed:demo` y levanta la API y la SPA. No toca Atlas ni usa tus credenciales: fija sus propios `MONGODB_URI`, `JWT_SECRET`, `ADMIN_*` y `DEMO_PASSWORD` con valores de prueba generados al arrancar, que imprime en la terminal junto con las cuentas de prueba. Los datos desaparecen al pararlo con Ctrl+C. Es el entorno con el que se validó M7.

### Roles

| Rol | Cómo se obtiene | Qué puede hacer |
|---|---|---|
| Visitante | Sin sesión | Catálogo, fichas, rankings y reseñas |
| Lector (`user`) | Registro en `/register` | Además: favoritos, reservas, reseñas, reportes, notificaciones y solicitar una cuenta de librería |
| Librería (`store`) | El administrador aprueba su solicitud | «Mi librería»: inventario, propuesta de libros, reservas y ajustes. Suspendida, solo puede confirmar recogidas |
| Administrador (`admin`) | `npm run seed` con `ADMIN_*` | Panel de administración completo |

### Migración de una base de V1

`npm run migrate:v2` adapta los datos de V1 al modelo de V2 (data-model.md § Migración). Por defecto **solo simula** y muestra qué cambiaría; `npm run migrate:v2 -- --apply` escribe y `-- --rollback` deshace los pasos reversibles. Ejecútala primero sobre una copia aislada (por ejemplo, una base `bookia_v2_dev` con los datos de V1 copiados con `mongodump` y `mongorestore`), como explica [quickstart.md](specs/002-bookia-v2/quickstart.md). Después, `npm run seed` sincroniza los índices.

### Portadas: `npm run covers:fill`

Busca en Open Library la portada de los libros que no tienen y la guarda en `cover_url`: primero por ISBN real, después por título y autor, y por último con una búsqueda libre que solo acepta resultados del mismo autor (recupera las traducciones, que Open Library suele tener con el título original). Por defecto **solo simula** y lista lo que encontró para cada libro; `npm run covers:fill -- --apply` lo guarda, con una entrada en `audit_logs` por libro, y nunca toca un libro que ya tenga portada. `-- --limit 20` revisa solo los 20 primeros. Vuelve a ejecutarlo cuando des de alta libros nuevos. Si una portada no te convence, cámbiala en **Editar libro**.

Para generar la SPA de producción: `npm run build` (deja el resultado en `frontend/dist/`).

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

## Estructura del backend

```text
backend/src/
├── config/        # env.js (dotenv + validación) y db.js (conexión única)
├── models/        # Book, Store, StoreBook, StoreApplication, Reservation, Review, ReviewReport,
│                  # Favorite, Notification, PriceReview, User, AuditLog, Author, Publisher, Genre
├── controllers/   # lógica de cada recurso
├── routes/        # endpoints por recurso, montados en /api
├── middlewares/   # authenticate, requireRole, loadOwnStore, requireActiveStore, validate…
├── services/      # transacciones, auditoría, reservas, calificaciones, moderación, cascadas…
├── validators/    # esquemas zod de entrada
├── jobs/          # vencimiento de reservas
├── utils/         # ISBN, búsqueda, paginación, serialización, CSP, cookie de sesión
└── scripts/       # seed, seed:demo, db:check y migrateV2
scripts/           # checkLicenses.js (npm run licenses) y devMemory.js (npm run dev:memory)
```

## Estructura del frontend

```text
frontend/
├── index.html        # lang="es" y fuentes de Google Fonts (Fraunces y Source Sans 3)
├── vite.config.js    # plugins de React y Tailwind, proxy /api, CSP del build y Vitest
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

V2 está completa: las ocho historias, la fase 7b de ajustes y el cierre (M7). Las propuestas de mejora de accesibilidad y responsive que salieron de la validación están en [`checklists/validation.md`](specs/002-bookia-v2/checklists/validation.md) § 4, pendientes de decisión.
