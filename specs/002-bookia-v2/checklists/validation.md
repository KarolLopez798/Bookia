# Validación de Bookia V2

**Feature**: `002-bookia-v2` | **Fecha**: 2026-10-25 | **Rama**: `002-bookia-v2`

Informe de M7 (T100, T101 y T102): calidad automática, revisión de accesibilidad y responsive, y los 12 escenarios de [quickstart.md](../quickstart.md).

## 1. Entorno de la validación manual

- **Base aislada en memoria** (decisión del usuario del 2026-10-25): `npm run dev:memory` arranca un *replica set* de MongoDB en memoria, ejecuta `seed` y `seed:demo` y levanta la API (`:3000`) y la SPA (`:5173`). No toca Atlas: `MONGODB_URI`, `JWT_SECRET`, `ADMIN_*` y `DEMO_PASSWORD` se fijan en el script con valores de prueba generados al arrancar, y dotenv no sobrescribe una variable que ya existe. Los datos desaparecen al pararlo.
- Para la validación sube `AUTH_RATE_LIMIT_MAX` a 200: el límite por IP de `/api/auth` (429) cortaría los cambios de cuenta. El bloqueo de una cuenta tras 5 fallos (FR-004) es otra regla y no cambia.
- Navegador integrado de la app de escritorio, con autorización del usuario para actuar con las cuentas de demostración. El «otro navegador» del escenario 1 y algunas preparaciones (segundo lector, reportes adicionales) se hicieron con `curl` contra la API local.
- Node 24.21.0.

## 2. Escenarios del quickstart (T102)

| # | Escenario | Resultado | Evidencia |
|---|---|---|---|
| 1 | Registro, cerrar sesión, entrar, cambiar el nombre y la contraseña; sesión antigua de otro navegador | ✅ | La sesión de `curl` responde `401 UNAUTHENTICATED` tras el cambio; la del navegador sigue y muestra «Se han cerrado tus otras sesiones». |
| 2 | Fallar 5 veces la contraseña | ✅ | Siempre «Correo o contraseña incorrectos», también con la contraseña correcta después; `locked_until` a 15 minutos. |
| 3 | Sin sesión: «cien anos», categoría, existencias, precio y ficha | ✅ | Encuentra «Cien años de soledad»; los cuatro filtros quedan en la URL; la ficha muestra las ofertas por librería; un libro agotado muestra «Actualmente no hay existencias en ninguna librería» y su oferta «Agotado». |
| 4 | Solicitud de librería: rechazo con motivo, otra, aprobación | ✅ | El lector ve el motivo en su página y en el panel de la campana; tras aprobar la segunda, la cuenta es de librería con «Mi librería» y el establecimiento creado. |
| 5 | Añadir un libro con stock 1; proponer un título parecido sin ISBN | ✅ | «Pedro Paramo» sin ISBN y con el mismo autor muestra «Puede que este libro ya esté en el catálogo» con «Usar este libro» y «Es un libro distinto». |
| 6 | Dos lectores, 1 unidad; la librería acepta las dos | ✅ | La primera se acepta; la segunda da «No hay unidades disponibles de este libro en la librería». Avisos: 2 `reservation_requested` a la librería y `reservation_accepted` a la lectora. |
| 7 | Recogida y vencimiento con plazo de 1 día y fecha ajustada | ✅ | La recogida deja el stock en 0. Con plazo de 1 día y `pickup_deadline` en el pasado, el job la vence: unidad liberada, aviso `reservation_expired` y auditoría con actor `null`. |
| 8 | Suspender con una pendiente y una aceptada | ✅ | El diálogo anuncia «Se rechazará 1 reserva pendiente». La pendiente queda `rejected` (`store_suspended`) con aviso al lector; la aceptada se recoge (`200`); el resto de escrituras da `403 STORE_SUSPENDED`; la oferta sale de la ficha pública. |
| 9 | Cinco lectores con favoritos y reseñas; uno con dos | ✅ | Populares: Aura 5 y Pedro Páramo 5 (empate alfabético) por delante de Cien años 2. Aura: 3,8 → 4,2 con 5 lectores al publicar el lector 1 su segunda reseña (cuenta la última); entra en Mejor calificados. |
| 10 | Reportar; ocultar, volver a mostrar y eliminar | ✅ tras corregir B1 | Ocultar: 4,0 con 4 lectores y sale de Mejor calificados; volver a mostrar: 4,2; eliminar: 4,0 y 5 reseñas. El registro guarda `hide`, `unhide` y `delete_permanent` sin el comentario. |
| 11 | Paneles Reseñas, Populares y registro | ✅ | Pendientes: 1 solicitud, 0 reportes, 0 precios. Reseñas y Populares coinciden con los escenarios 9 y 10; el registro muestra las moderaciones y las reservas «Por Tomás Prueba». |
| 12 | Librería: `PATCH /api/myStore/books/<libro de otra tienda>` y `/api/stores` | ✅ | `404` «El libro no está en tu inventario» en PATCH y DELETE, sin cambiar la oferta ajena; `403` en `/api/stores`, `/api/stores/:id/activate` y `/api/auditLogs`; `400` si se inyecta `store_id`. |

**Un error de la propia prueba, no de la app (escenario 12)**: el primer intento usó Pedro Páramo, que la librería demo sí tenía en su inventario (fuera de la primera página del listado que se consultó). El PATCH y el DELETE actuaron, correctamente, sobre su propia oferta, que quedó modificada y retirada en la base en memoria. Se repitió con un libro que solo tiene otra tienda.

**Texto con caracteres extraños en algunas reseñas**: lo provocó `curl` desde Git Bash, que envió los acentos con la codificación de Windows. No es un fallo de la app.

## 3. Fallos encontrados y corregidos

| Id | Dónde | Fallo | Corrección |
|---|---|---|---|
| B1 | `ReportCard` (M6) | Al ocultar una reseña se resuelven sus reportes, y las acciones solo se ofrecían en los pendientes: no había ninguna forma de volver a mostrarla ni de eliminarla desde la interfaz (FR-048). | Las acciones dependen del estado de la reseña: una oculta ofrece «Volver a mostrar» y «Eliminar definitivamente» también desde un reporte resuelto; «Descartar» sigue siendo solo para pendientes. Prueba nueva en `ReportsPage.test.jsx`. |
| B2 | `NotificationsPanel` (T106) | El panel se alineaba siempre a la derecha de la campana. En el menú móvil y con la cabecera partida en dos líneas (768 px) la campana queda a la izquierda, y el panel se abría fuera de la pantalla (`left: -268 px`). | Al abrirlo se mira en qué mitad de la pantalla está la campana y el panel se alinea hacia ese lado. Comprobado a 360 px (16–344), 768 px (24–376) y 1280 px (581–933). Prueba nueva en `NotificationsPanel.test.jsx`. |

## 4. Revisión de accesibilidad y responsive (T101)

Se recorrieron con un script en el navegador todas las pantallas nuevas de V2 de los tres roles a 360 px, 768 px y 1280 px: desbordamiento horizontal, elementos fuera del ancho, botones y enlaces sin nombre, campos sin etiqueta, imágenes sin `alt`, un único `h1` y objetivos de menos de 24 px (WCAG 2.2, 2.5.8). Además se revisaron a mano los diálogos, el panel de notificaciones, el menú móvil y las tablas.

**Lo que está bien**: ninguna página desborda en horizontal en los tres anchos; todos los campos tienen etiqueta; no hay imágenes sin `alt` ni controles sin nombre; un `h1` por página; `ConfirmDialog` tiene `role=dialog`, `aria-modal`, título con nombre, foco inicial dentro, atrapa el foco y se cierra con Esc; el grupo de estrellas es un `radiogroup` con «1 estrella»…«5 estrellas»; el foco es visible con el contorno global de 3 px; los avisos usan `role=status` o `role=alert`.

**Propuestas de corrección** (T101 pide proponerlas aparte). **Aplicadas el 2026-10-25** con la aprobación del usuario: H1 a H8 y H10, con la versión mínima de H4 (una región `role=status` que anuncia cuántos resultados hay). **El 2026-10-26 se completó H4** con el patrón *combobox* de ARIA. Por el rediseño visual en curso se hicieron con el cambio de estilo mínimo. **El 2026-11-20 se aplicó H9**, extendida a Administración de libros a petición del usuario.

| Id | Tipo | Hallazgo | Propuesta | Estado |
|---|---|---|---|---|
| H1 | Usabilidad | Al cerrar sesión desde una página protegida (`/me`, `/me/storeApplication`) se acaba en `/login?next=<página>` en vez de en el inicio. | Navegar al inicio antes de vaciar la sesión, o que `RequireAuth` no añada `next` tras un cierre de sesión. | Aplicada: se navega al inicio antes de vaciar la sesión |
| H2 | Accesibilidad | Botones repetidos sin contexto en las tarjetas: «Aprobar»/«Rechazar» (Solicitudes, Precios), «Aceptar»/«Rechazar» (reservas de la librería) y las acciones de Reportes. | `aria-label` con el nombre de la tienda, del libro o del lector, como ya hacen «Reservar en Librería X» y «Suspender Librería X». | Aplicada: nombre accesible con la tienda, el libro o el lector (también «Usar este libro») |
| H3 | Accesibilidad | Si el diálogo de confirmación cierra y el control que lo abrió ya no existe (la tarjeta desaparece o la sustituye un aviso), el foco cae en `<body>`. | Mover el foco al aviso resultante o al encabezado de la lista. | Aplicada: `restoreFocus` lleva el foco al `h1` si el control desaparece, también después de cerrar |
| H4 | Accesibilidad | `EntityPicker` (libros, autores y editoriales) muestra las sugerencias como botones sueltos, sin `role=combobox`/`listbox` ni `aria-live`: un lector de pantalla no oye que hay resultados. | Patrón *combobox* de ARIA, o al menos una región `aria-live` con «N resultados». | Aplicada: *combobox* de ARIA con `listbox` (flechas, Intro y Esc; también «Crear …») y la región `role=status` con el número de resultados |
| H5 | Accesibilidad | El aviso de posibles duplicados del formulario de libro aparece sin `role=alert` ni foco: no se anuncia que el libro no se guardó. | `role=alert` en el aviso o mover el foco a su encabezado. | Aplicada: el foco va al encabezado del aviso |
| H6 | Accesibilidad | Los enlaces «Volver a…» y los botones «Ver comentarios de…» miden 20 px de alto (por debajo de 24 px). Están aislados, así que cumplen la excepción de espaciado de 2.5.8, pero son pequeños para el dedo. | `min-h-6` o `py-1`. | Aplicada: `min-h-6` (24 px) |
| H7 | Responsive | A 360 px la tabla de Populares del panel (`min-w-120`) se desplaza y deja fuera la columna «Favoritos». | Quitar el ancho mínimo o mostrar la cifra junto al título en el móvil. | Aplicada: sin ancho mínimo |
| H8 | Usabilidad | El registro etiqueta las acciones de inventario con el id del libro («6ade… @ Librería Demo Centro»). | Guardar el título en `entity_label` de `store_book`. | Aplicada: la etiqueta lleva el título (solo las entradas nuevas: el registro es inmutable) |
| H9 | Responsive | A 360 px el inventario de la librería se desplaza en horizontal y «Guardar», «Quitar» y «Ficha local» quedan fuera de la vista. A 768 px cabe. | Tarjetas en lugar de tabla por debajo de `md`. | Aplicada: por debajo de 1024 px (`lg`) cada libro es una tarjeta (una columna en el móvil y dos desde 640 px), también en Administración de libros. Tras el rediseño, a 768 px la tabla del inventario (860 px) ya no cabía, así que el corte pasó de `md` a `lg`. Fila y tarjeta comparten `useInventoryItem`, y `useMediaQuery` elige una u otra sin recargar |
| H10 | Accesibilidad | El foco de `EntityPicker` solo cambia el color del borde (gris a azul marino). | El mismo contorno de 3 px que `FormField` y `SearchBar` (`focus-within:outline-3`). | Aplicada: el mismo contorno de 3 px que `FormField` |

**Otro aviso**: el *build* producía un JS de 571 kB (162 kB comprimido) y Vite avisaba de que superaba 500 kB. **Resuelto el 2026-10-25**: las páginas se cargan por rutas (`lazy` de React Router) salvo inicio, catálogo, ficha y 404. La primera visita descarga 426 kB (137 kB comprimidos) y la administración y la librería solo se descargan al entrar en ellas; el resto del paquete inicial es React, React DOM y React Router.

## 5. Calidad automática (T100)

Última ejecución el 2026-10-25:

| Comprobación | Resultado |
|---|---|
| `npm run lint` (ESLint y Prettier) | Sin errores |
| Backend (Vitest, Supertest y replica set en memoria) | 59 archivos y **447 pruebas** superadas. Cobertura de `controllers`, `services`, `middlewares`, `utils` y `jobs`: 98,97 % de sentencias, 93,79 % de ramas, 99,7 % de funciones y 99,55 % de líneas |
| Frontend (Vitest, React Testing Library y jsdom) | 50 archivos y **272 pruebas** superadas. Cobertura: 93,15 % de sentencias, 87,79 % de ramas, 86,51 % de funciones y 94,66 % de líneas |
| `npm run build` | Compila: 571 kB de JS (162 kB comprimido) y 30 kB de CSS |
| Límite de 300 líneas | Ningún archivo lo supera (el mayor, `storeLifecycleService.js`, tiene 300) |
| Estilos en línea (`style=`) | Ninguno |
| Rendimiento (T098) | Ningún `COLLSCAN` en los listados con 10 000 libros, 500 librerías, 200 lectores, 5 000 reservas, 20 000 reseñas y 20 000 entradas de auditoría; medianas de 5 a 18 ms |
| Licencias (T099) | `npm run licenses` en verde con la constitución 1.0.2: 36 directas y 380 transitivas |
| Autorización (T097) | Todas las rutas protegidas de V2 por rol y las públicas sin sesión; ningún `it.todo` |

## 6. Migración de la base real de Atlas (2026-10-26)

Con la autorización expresa del usuario y con su `npm run dev` parado:

1. **Estado previo** (solo lecturas): la base `bookia` estaba a medio camino. Ya tenía los índices y los datos de demostración de un `seed`/`seed:demo` de V2 (sin el índice antiguo de ISBN, con 2 libros de demostración sin ISBN), pero la migración nunca se había aplicado: las 4 tiendas no tenían `status`, así que la V2 mostraba todos los libros «Sin existencias».
2. **Respaldo**: copia íntegra de `bookia` (documentos e índices) en `bookia_v1_backup`, con los recuentos comprobados colección a colección. No se ha tocado después.
3. **Ensayo**: otra copia en `bookia_v2_ensayo`, `migrate:v2 --apply`, plan a cero y la API contra la copia: 302 libros, 278 con existencias, fichas con sus ofertas, filtros de precio y rankings.
4. **Base real**: el plan no había cambiado; `migrate:v2 --apply` dio exactamente lo mismo que el ensayo: 4 tiendas, 334 precios heredados del libro (registrados en `audit_logs` para poder revertirlos), 300 libros con sus contadores, 302 libros recalculados y 1 usuario con `token_version`. Ninguna oferta se quedó sin precio. La API contra `bookia` muestra los mismos resultados que el ensayo.

La base `bookia_v2_dev`, que ya existía en el clúster con datos, no se ha tocado. Para volver atrás: `npm run migrate:v2 -- --rollback` o restaurar desde `bookia_v1_backup`, que se conserva. La copia de ensayo `bookia_v2_ensayo` se borró el mismo día a petición del usuario.

## 7. Portadas de la base real (2026-10-26)

Ningún libro de `bookia` tenía `cover_url`: los 8 con ISBN real no la tenían guardada, 288 llevan ISBN de ejemplo (979-0) y 2 no tienen ISBN. Con la autorización del usuario, `npm run covers:fill -- --apply` guardó **290 portadas** de Open Library (9 por ISBN, 197 por título y autor y 84 por autor; se revisaron las 84 a mano y todas son la obra correcta, a menudo con la portada de la edición original). Quedan 12 con la portada genérica: los 2 libros de demostración y 10 que Open Library no tiene con suficiente fiabilidad (por ejemplo, «Ana Karenina» o «El elogio de la sombra»); se pueden poner a mano desde **Editar libro**. Cada portada guardada tiene su entrada en `audit_logs`.

