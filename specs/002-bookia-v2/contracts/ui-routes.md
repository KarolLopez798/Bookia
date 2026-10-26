# Contrato: rutas de la SPA de Bookia V2

**Feature**: `002-bookia-v2`

Guardas: `RequireAuth` redirige a `/login?next=<ruta>`; `RequireRole(roles)` muestra `ForbiddenPage` si el rol no coincide. El backend aplica siempre sus propios controles.

## Públicas

| Ruta | Página | Contenido |
|---|---|---|
| `/` | `HomePage` | Búsqueda, `CategorySelect`, Mejor calificados (6), Populares (6), Novedades (6), con estados vacíos |
| `/books` | `CatalogPage` | Búsqueda y, en un menú desplegable junto a ella (`CatalogFilters`, con el número de filtros activos en el botón), filtros de categoría, autor, disponibilidad y precio; todo sincronizado con la URL. Rejilla y paginación |
| `/categories` | `CategoriesPage` | Lista de las categorías; cada una enlaza a `/books?genre=<slug>` |
| `/books/:id` | `BookDetailPage` | Portada, datos, calificación, ofertas con `ReserveButton`, `FavoriteButton` y reseñas (lista, formulario y reportes) |
| `/rankings/popular` | `PopularPage` | Ranking por favoritos |
| `/rankings/top` | `TopRatedPage` | Ranking por calificación (mínimo 5 usuarios) |
| `/login`, `/register` | `LoginPage`, `RegisterPage` | |

## Lector (`RequireRole(['user'])`)

| Ruta | Página |
|---|---|
| `/me` | `ProfilePage`: datos de la cuenta, cambio de nombre y contraseña, accesos a favoritos, reservas, reseñas y solicitud de librería |
| `/me/favorites` | `MyFavoritesPage` |
| `/me/reservations` | `MyReservationsPage` (filtro por estado y cancelación) |
| `/me/reviews` | `MyReviewsPage` (editar y borrar) |
| `/me/storeApplication` | `StoreApplicationPage` (formulario y estado de sus solicitudes) |

## Cualquier cuenta (`RequireAuth`)

| Ruta | Página |
|---|---|
| `/notifications` | `NotificationsPage` («Ver todas»); en la cabecera, `NotificationBell` con el contador despliega `NotificationsPanel` en la misma página (T106) |
| `/account` | `ProfilePage` reducido para librería y administrador (nombre y contraseña) |

## Librería (`RequireRole(['store'])`)

| Ruta | Página |
|---|---|
| `/store` | `StoreDashboardPage`: estado (aviso si está suspendida), reservas pendientes y accesos |
| `/store/inventory` | `StoreInventoryPage`: stock, precio y ficha local editables, y alta de libros del catálogo. Anuncia los precios en revisión (T111) |
| `/store/inventory/propose` | `ProposeBookPage`: formulario de libro con la comprobación de duplicados previa |
| `/store/reservations` | `StoreReservationsPage`: aceptar, rechazar, cancelar con motivo y confirmar recogida |
| `/store/settings` | `StoreSettingsPage`: horario, teléfono y plazo de recogida |

## Administrador (`RequireRole(['admin'])`)

| Ruta | Página |
|---|---|
| `/admin` | `AdminDashboardPage`: contadores de solicitudes, reportes y precios pendientes, y accesos a todas las secciones (M6, V2-R20). |
| `/admin/applications` | `ApplicationsPage` |
| `/admin/prices` | `PriceReviewsPage`: aprobar, o rechazar con un motivo, los precios de más de $3,000.00 de las librerías (T111) |
| `/admin/stores` | `AdminStoresPage`: suspender, activar, asignar propietario y retirar |
| `/admin/books`, `/admin/books/new`, `/admin/books/:id/edit` | Las de V1, adaptadas (ISBN opcional, portada, duplicados) |
| `/admin/reports` | `ReportsPage`: cola de reportes con ocultar, volver a mostrar, eliminar y descartar, cada uno con confirmación y nota opcional |
| `/admin/reviews` | `ReviewStatsPage`: por libro, con los comentarios desplegables |
| `/admin/popular` | `AdminPopularPage` |
| `/admin/audit` | `AuditLogPage`: filtro por tipo de objeto y detalle desplegable del antes y el después |

## Navegación por rol (`NavBar`)

| Rol | Enlaces |
|---|---|
| Visitante | Inicio, Categorías, Mejor calificados, Populares, Iniciar sesión, Crear cuenta |
| Lector | Inicio, Categorías, Mejor calificados, Populares, Favoritos, Reservas, Perfil, campana, Cerrar sesión |
| Librería | Inicio, Categorías, Mejor calificados, Populares, Mi librería, campana, Cuenta, Cerrar sesión |
| Administrador | Inicio, Categorías, Mejor calificados, Populares, Administración, campana, Cuenta, Cerrar sesión |

Por debajo de 768 px los enlaces se agrupan en un menú desplegable accesible, con `aria-expanded` y cierre con Esc.
