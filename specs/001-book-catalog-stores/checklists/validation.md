# Validación del MVP de Bookia

**Feature**: `001-book-catalog-stores` | **Fecha**: 2026-10-20 | **Rama**: `main`

Informe de cierre del MVP (incremento 5, T133 y T135). Las casillas sin marcar de las secciones 6 y 7 son las comprobaciones que hace el usuario en el navegador.

## 1. Alcance aprobado

| Incluido | Excluido (versiones futuras) |
|---|---|
| Catálogo público: búsqueda por título o autor sin tildes, filtro por género y paginación (historia 1) | Registro y bloqueo de cuentas (historia 4); el registro es la siguiente funcionalidad prevista |
| Detalle del libro con establecimientos, precio por tienda y disponibilidad (historia 1) | Reservas (historia 5) |
| Inicio y cierre de sesión del administrador | Favoritos (historia 6) |
| Gestión de libros, con autores y editoriales creables en línea (historia 2) | Gestión de usuarios y consulta de la auditoría (historia 7) |
| Gestión de establecimientos e inventario (historia 3) | Edición o borrado de autores y editoriales desde la interfaz |

## 2. Funcionalidades completadas

| Incremento | Commit | Contenido |
|---|---|---|
| 1. Base | `820d291` | SPA (React 19, Vite 8, React Router 7 y Tailwind 4) y tema visual D. Cliente de la API, sesión, cabecera de visitante y de administrador, login, rutas `/admin` protegidas, y páginas 404 y sin permiso. |
| 2. Catálogo | `e42113c` | Catálogo con el estado en la URL, filtro de 20 géneros con colores, y detalle con disponibilidad o «Agotado». Estados de carga, vacío y error. |
| 3. Libros | `b4bee48` | Lista, alta, edición y baja con impacto. Validación en el cliente y errores de la API por campo. Avisos de confirmación. |
| 4. Establecimientos | `99dcc25` | Tarjetas de tiendas, formulario, baja con impacto, e inventario editable en línea con buscador de libros. Catálogo de demostración de 300 libros. |
| 5. Cierre | (este commit) | Corrección de contraste, documentación, `tasks.md` actualizado y este informe. |

**Cambios de backend aprobados durante el MVP**: `PATCH /books/:id` acepta `publication_year: null` y `PATCH /stores/:id` acepta `phone: null`. Los dos tienen prueba de integración y están anotados en `contracts/rest-api.md`.

## 3. Pruebas ejecutadas

Última ejecución el 2026-10-20 con Node 24.21.0:

| Comprobación | Resultado |
|---|---|
| `npm run lint` (ESLint y Prettier) | Sin errores ni advertencias |
| Pruebas del backend (Vitest, Supertest y replica set en memoria) | 9 archivos y **71 pruebas** superadas. Cobertura: 97,8 % de sentencias, 90,9 % de ramas, 97,4 % de funciones y 98,9 % de líneas |
| Pruebas del frontend (Vitest, React Testing Library y jsdom) | 17 archivos y **95 pruebas** superadas, en 3 ejecuciones seguidas. Cobertura de `hooks`, `services` y `utils`: 95,3 % de sentencias, 94,5 % de ramas, 90 % de funciones y 97,7 % de líneas |
| `npm run build` | Compila: 394 kB de JS (119 kB comprimido) y 24 kB de CSS |
| Límite de 300 líneas | Ningún archivo de código lo supera (el mayor del frontend tiene 247) |
| Estilos en línea (`style=`) en el JSX | Ninguno |

**Verificación contra MongoDB Atlas.** `db:check`, `seed` y `seed:demo` funcionan. A través del proxy de Vite se comprobaron la configuración, la búsqueda sin tildes, el filtro combinado, el detalle con 2 tiendas, el estado agotado, un libro sin tiendas, la respuesta 404 o 400 ante un id inexistente o mal formado, el login correcto e incorrecto (cookie `HttpOnly`, `Secure` y `SameSite=Strict`) y el logout. Los incrementos 3 y 4 se verificaron solo con pruebas automáticas, por decisión del usuario.

**Fallo intermitente corregido.** Dos pruebas de página (`AdminBooksPage` y `CatalogPage`) comprobaban la llamada a la API antes de que React volviera a pintar la página. Ahora esperan esa llamada. El fallo estaba en la prueba, no en la aplicación.

## 4. Revisión de accesibilidad (estática)

- Todos los campos tienen `label`, `legend` o `aria-label`. Hay foco visible, el diálogo atrapa el foco y se cierra con Esc, y los estados no dependen solo del color (texto, `aria-pressed`, subrayado).
- Las 32 combinaciones de color del texto superan 4.5:1; la más justa es el enlace naranja sobre crema, con 5,01:1.
- **Corregido con aprobación**: el borde de los campos pasó de `#C9D2DE` (1,53:1) a `#7B8794` (3,66:1, WCAG 1.4.11), y el texto de ejemplo pasó al gris del tema (7,5:1).

## 5. Datos de demostración

- 300 libros, 15 en cada uno de los 20 géneros, y 4 tiendas «Demo» ficticias.
- Los títulos, los autores y el año de primera publicación son reales.
- El ISBN de los 288 libros añadidos es **de ejemplo**, con el prefijo 979-0 (ISMN, que no usa ningún libro). Los precios y el inventario también son de ejemplo.
- `seed:demo` es idempotente: vuelve a crear los datos de demostración que se hayan borrado.

## 6. Revisión visual pendiente (usuario)

Con `npm run dev`, abre <http://localhost:5173> y las herramientas de desarrollo del navegador (modo dispositivo). Revisa a **360 px**, **768 px** y **escritorio**:

- [ ] Cabecera: el logo y los enlaces se ajustan sin solaparse, también con la sesión de administrador (5 elementos).
- [ ] Catálogo: una columna a 360 px. Los géneros se desplazan en horizontal en el móvil y se reparten en filas en el escritorio. La paginación es legible.
- [ ] Detalle: el panel del libro y «Dónde conseguirlo» se apilan en el móvil y quedan lado a lado en el escritorio.
- [ ] Login: el formulario se ve centrado y completo a 360 px.
- [ ] Administración de libros: la tabla se desplaza dentro de su caja sin desplazar la página. El formulario se ve en una columna en el móvil.
- [ ] Establecimientos: una tarjeta por fila a 360 px.
- [ ] Inventario: el formulario «Añadir libro» se ajusta y la tabla se desplaza dentro de su caja.
- [ ] Teclado: Tab recorre los controles con el foco naranja visible, y el diálogo de baja se cierra con Esc.
- [ ] Bordes de los campos: se distinguen con claridad (cambio de contraste del incremento 5).

## 7. Escenarios manuales pendientes (usuario)

Estos escenarios escriben en Atlas:

- [ ] Crear un libro con un autor nuevo, comprobar que aparece en el catálogo, editarlo (vaciar el año) y eliminarlo.
- [ ] Intentar crear un libro con el ISBN de *Aura* (`9789684113466`): debe mostrar «Ya existe un libro con ese ISBN».
- [ ] Crear una tienda, asociarle un libro con stock 5 y precio $18.50, y ver el detalle público. Vaciar el precio propio y ver el de referencia.
- [ ] Quitar el teléfono de una tienda y eliminar la tienda: el libro sigue en el catálogo.

## 8. Limitaciones conocidas y pendientes

- **Historias 4 a 7** sin implementar. Tampoco existen el script de licencias, la integración continua (CI) ni las pruebas de autorización y rendimiento (T006, T007, T128 y T129).
- **Pruebas unitarias incompletas** de `getBook`, `adminBooksController` y `storesController` (T040, T055 y T068). La cobertura de integración sí existe y se cumple el umbral del 70 %.
- **Autores y editoriales sin pantalla de gestión**: los que se creen en línea y queden sin libros solo se pueden borrar con la API.
- **Título de pestaña fijo**: siempre es «Bookia», no cambia según la página.
- **Dependencias externas**:
  - Las fuentes se cargan desde Google Fonts (decisión aprobada), lo que transmite la IP del visitante a Google.
  - npm avisa de scripts de instalación sin autorizar en `bcrypt` y `mongodb-memory-server`; funcionan, pero conviene revisarlo en una instalación limpia.
- **Revisión visual** del diseño responsive y escenarios de las secciones 6 y 7 pendientes de hacer en un navegador real.
