# Bookia

> Aplicacion web/movil en la cual podremos visualizar los libros y librerias disponibles en tu localidad, fomentando la lectura sin necesidad de tener la incertidumbre de si encontraras lo que buscabas

Aplicación web para consultar libros y saber en qué puntos de venta de Huauchinango, Puebla, están disponibles. Este repositorio es un monorepo con workspaces de npm:

- `backend/`: API REST con Node.js, Express 5, Mongoose 8 y MongoDB Atlas.
- `frontend/`: SPA con React 19, Vite 8, React Router 7 (modo *data*) y Tailwind CSS 4, con iconos Phosphor.

El MVP incluye el catálogo público con búsqueda, filtro por género y detalle con disponibilidad por tienda; el inicio de sesión del administrador; y la gestión de libros, establecimientos e inventario.

- Especificación, modelo de datos y contrato de la API: [`specs/001-book-catalog-stores/`](specs/001-book-catalog-stores/).
- Reglas del proyecto: [`.specify/memory/constitution.md`](.specify/memory/constitution.md).

## Requisitos

- Node.js 24 LTS y npm 11.
- Un clúster de MongoDB Atlas. El nivel gratuito M0 sirve: es un *replica set*, que es lo que necesitan las transacciones.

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
| `CURRENCY` | No | `MXN` por defecto. Los precios se guardan en centavos enteros. |
| `PORT` | No | `3000` por defecto. |
| `BCRYPT_ROUNDS` | No | `12` por defecto; el mínimo es 10. |
| `CORS_ORIGIN` | No | Solo si una SPA en otro origen consume la API. |
| `AUTH_RATE_LIMIT_MAX` | No | Peticiones a `/api/auth/*` por IP cada 15 minutos (20 por defecto). |
| `COVER_HOSTS` | No | Dominios desde los que se admiten portadas, separados por comas (`covers.openlibrary.org` por defecto). La API rechaza cualquier otro dominio, y `npm run build` usa la misma lista en la *Content Security Policy* de la SPA. Si la cambias, reinicia la API y vuelve a compilar la SPA. |

Si falta una variable obligatoria o tiene un formato incorrecto, la API no arranca y explica qué falta.

## 3. Instalar y ejecutar

Desde la carpeta `bookia/`:

```powershell
npm install          # instala las dependencias de todos los workspaces
npm run db:check     # comprueba la conexión con Atlas, el replica set y las colecciones
npm run seed         # crea los índices, los 20 géneros y el administrador inicial
npm run seed:demo    # opcional: 300 libros (15 por género) y 4 tiendas de demostración
npm run dev          # API en http://localhost:3000/api y SPA en http://localhost:5173
```

`npm run dev` arranca a la vez la API y la SPA con `concurrently`; las dos se recargan al guardar. Si prefieres dos terminales, usa `npm run dev:api` y `npm run dev:web`. La SPA envía `/api` a la API a través del proxy de Vite, así que la cookie de sesión funciona sin configurar CORS.

Abre <http://localhost:5173>. El catálogo es público; para gestionar libros y establecimientos, pulsa **Iniciar sesión** y entra con `ADMIN_EMAIL` y `ADMIN_PASSWORD`.

- Los dos seeds son **idempotentes**: buscan cada registro por su clave natural (slug, ISBN, nombre…) y solo crean lo que falta, así que puedes repetirlos sin duplicar nada. Por eso `seed:demo` vuelve a crear los datos de demostración que hayas borrado.
- `seed:demo` carga **datos de demostración**. `seed:demo` se niega a ejecutarse con `NODE_ENV=production`.
- Si defines `DEMO_PASSWORD` en `backend/.env`, `seed:demo` crea además tres cuentas de demostración con esa contraseña: `lectora.demo@bookia.test` (lector), `libreria.demo@bookia.test` (librería propietaria de «Librería Demo Centro») y `solicitante.demo@bookia.test` (lector con una solicitud de librería pendiente). Sin `DEMO_PASSWORD` no se crea ninguna cuenta. Si existen las cuentas de lector, añade también algunos favoritos y reseñas de ejemplo (M5). Una cuenta con esos correos y otro rol (por ejemplo, la librería demo que volvió a ser lectora al retirarse su tienda) no se toca ni se usa.
  - Las 4 tiendas son **ficticias**: tienen nombres y direcciones de ejemplo. Bórralas antes de cargar los establecimientos reales.
  - Los títulos, autores y años de los libros son reales, pero el ISBN de los 288 libros del catálogo ampliado (`backend/src/scripts/demoCatalog*.js`) **es de ejemplo**: usa el prefijo 979-0, reservado a partituras, para que no coincida con ninguna edición real. Los precios y el inventario también son de ejemplo.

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
```

Las pruebas no usan Atlas:

- **Backend**: levantan un *replica set* en memoria con `mongodb-memory-server`, que descarga un binario de MongoDB la primera vez.
- **Frontend**: React Testing Library sobre jsdom, con los servicios de la API simulados.

## 5. Probar la API

La sesión viaja en la cookie `bookia_session`, que es `httpOnly`, `secure` y `sameSite=strict`. Los navegadores y curl aceptan cookies `secure` en `http://localhost`. Los ejemplos usan `curl.exe` en PowerShell; `cookies.txt` guarda la sesión entre peticiones.

```powershell
# Iniciar sesión como administrador (los datos del .env)
curl.exe -c cookies.txt -H "Content-Type: application/json" `
  -d '{\"email\":\"admin@ejemplo.com\",\"password\":\"TuPassword123\"}' http://localhost:3000/api/auth/login
curl.exe -b cookies.txt http://localhost:3000/api/auth/me
```

### Consultas públicas (no requieren sesión)

| Operación | Petición |
|-----------|----------|
| Listar libros (20 por página) | `GET /api/books?page=1&limit=20` |
| Buscar por título (sin tildes) | `GET /api/books?q=cien%20anos` |
| Buscar por autor | `GET /api/books?q=garcia%20marquez` o, con el id, `GET /api/books?author_id=<id>` |
| Filtrar por género (y combinar) | `GET /api/books?genre=novela&q=soledad` |
| Detalle con disponibilidad por tienda | `GET /api/books/<id>` |
| Géneros / configuración | `GET /api/genres`, `GET /api/config` |
| Autores y editoriales | `GET /api/authors?q=paz`, `GET /api/publishers`, `GET /api/authors/<id>` |

### Gestión (solo administrador; sin sesión responde 401 y con rol `user`, 403)

```powershell
# Autor y editorial
curl.exe -b cookies.txt -H "Content-Type: application/json" -d '{\"name\":\"Juan Rulfo\"}' http://localhost:3000/api/authors
curl.exe -b cookies.txt -H "Content-Type: application/json" -d '{\"name\":\"Cátedra\"}' http://localhost:3000/api/publishers

# Libro: precios en centavos (21900 = $219.00 MXN); author_ids es una lista ordenada
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -d '{\"title\":\"Pedro Páramo\",\"author_ids\":[\"<authorId>\"],\"genre_id\":\"<genreId>\",\"publisher_id\":\"<publisherId>\",\"isbn\":\"978-84-376-0418-3\",\"price_cents\":21900}' `
  http://localhost:3000/api/books

# Editar (parcial) y borrar
curl.exe -b cookies.txt -X PATCH -H "Content-Type: application/json" -d '{\"price_cents\":19900}' http://localhost:3000/api/books/<bookId>
curl.exe -b cookies.txt http://localhost:3000/api/books/<bookId>/deletionImpact
curl.exe -b cookies.txt -X DELETE http://localhost:3000/api/books/<bookId>

# Punto de venta en Huauchinango
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -d '{\"name\":\"Librería X\",\"address\":\"Calle y número, Centro, 73160 Huauchinango, Pue.\",\"opening_hours\":\"L–V 9:00–19:00\"}' `
  http://localhost:3000/api/stores
curl.exe -b cookies.txt http://localhost:3000/api/stores
curl.exe -b cookies.txt -X PATCH -H "Content-Type: application/json" -d '{\"phone\":\"776 000 0000\"}' http://localhost:3000/api/stores/<storeId>

# Inventario: asociar un libro a la tienda con stock y precio propio opcional
curl.exe -b cookies.txt -H "Content-Type: application/json" `
  -d '{\"book_id\":\"<bookId>\",\"stock\":5,\"store_price_cents\":18500}' http://localhost:3000/api/stores/<storeId>/books
curl.exe -b cookies.txt http://localhost:3000/api/stores/<storeId>/books
curl.exe -b cookies.txt -X PATCH -H "Content-Type: application/json" -d '{\"stock\":3}' http://localhost:3000/api/stores/<storeId>/books/<bookId>
curl.exe -b cookies.txt -X DELETE http://localhost:3000/api/stores/<storeId>/books/<bookId>
curl.exe -b cookies.txt -X DELETE http://localhost:3000/api/stores/<storeId>
```

Cada alta, cambio y baja de libros, autores, editoriales, tiendas e inventario deja una entrada en la colección `audit_logs` (visible en Atlas → *Browse Collections*). Los errores siguen siempre el formato `{"error": {"code", "message", "details?"}}`; la lista de códigos está en el [contrato](specs/001-book-catalog-stores/contracts/rest-api.md).

## Estructura del backend

```text
backend/src/
├── config/        # env.js (dotenv + validación) y db.js (conexión única)
├── models/        # Author, Publisher, Genre, Book, Store, StoreBook, User, AuditLog
├── controllers/   # lógica de cada recurso
├── routes/        # endpoints por recurso, montados en /api
├── middlewares/   # authenticate, requireRole, validate, rateLimit, errores
├── services/      # transacciones, auditoría, cascadas y referencias de libros
├── validators/    # esquemas zod de entrada
├── utils/         # ISBN, búsqueda, paginación, serialización, cookie de sesión
└── scripts/       # seed, seed:demo (con el catálogo ampliado demoCatalog*.js) y db:check
```

## Estructura del frontend

```text
frontend/
├── index.html        # lang="es" y fuentes de Google Fonts (Fraunces y Source Sans 3)
├── vite.config.js    # plugins de React y Tailwind, proxy /api y configuración de Vitest
├── src/
│   ├── main.jsx      # AuthProvider + RouterProvider
│   ├── routes.jsx    # tabla de rutas (contracts/ui-routes.md, alcance del MVP)
│   ├── index.css     # Tailwind y el tema visual (colores, fuentes y tonos de género)
│   ├── components/   # cabecera, tarjetas, filtros, diálogos, campos, selectores…
│   ├── context/      # AuthContext (sesión)
│   ├── hooks/        # useAuth, useBooks, useBook, useAdminList, useStore, useToast…
│   ├── pages/        # catálogo, detalle, login, 404 y sin permiso; admin/ para la gestión
│   ├── services/     # apiClient y un servicio por recurso de la API
│   └── utils/        # formato de precios, colores de género y formularios
└── tests/            # pruebas de servicios, utilidades, hooks, componentes y páginas
```

## Pendiente

El MVP cubre las historias 1, 2 y 3 y el inicio de sesión. Según `specs/001-book-catalog-stores/tasks.md`, queda pendiente:

- Registro y bloqueo de cuentas (historia 4).
- Reservas (historia 5).
- Favoritos (historia 6).
- Gestión de usuarios y consulta de la auditoría (historia 7).
- Script de licencias (`npm run licenses`), integración continua y pruebas de autorización y rendimiento (tareas T006, T007, T128 y T129).
