# Contrato de rutas de la SPA: cambios de V3

Amplía `specs/002-bookia-v2/contracts/ui-routes.md`. Las páginas nuevas siguen el sistema de diseño del rediseño (D0 a D6) y se cargan por rutas (`lazy`), salvo las públicas de cuenta, que son pequeñas.

## Rutas nuevas

| Ruta | Acceso | Página |
|---|---|---|
| `/forgotPassword` | Público | Formulario con el correo y el mensaje idéntico de FR-010 |
| `/resetPassword/:token` | Público | Comprueba el enlace; si vale, pide la contraseña nueva; si no, ofrece pedir otro |
| `/verifyEmail/:token` | Público | Verifica y muestra el resultado; con sesión, actualiza el estado de la cuenta |
| `/admin/users` | Admin | Gestión de usuarios: búsqueda, filtros de rol y estado, tabla en escritorio y tarjetas en el móvil (patrón de H9), acciones de desactivar, reactivar, nombrar y retirar administrador con `ConfirmDialog` |
| `/admin/reviews/removed` | Admin | Reseñas eliminadas por moderación con la acción «Restaurar». Se llega desde el panel y desde `/admin/reports` |

## Cambios en páginas existentes

| Ruta | Cambio |
|---|---|
| `/login` | Enlace «¿Olvidaste tu contraseña?» |
| `/register` | Tras registrarse, aviso de que debe verificar el correo |
| `/me` (perfil) | Secciones «Correo» (verificado o no, reenviar) y «Avisos» (correo sí o no; push en este navegador con su permiso, y lista de navegadores suscritos) |
| Toda la app con sesión | Aviso persistente y discreto si el correo no está verificado, con «Reenviar correo» |
| `ReserveButton`, `ReviewForm`, `ReportDialog`, `/me/storeApplication` | Si la cuenta no está verificada, explican por qué no se puede y ofrecen reenviar el correo, en lugar de fallar al enviar |
| `/admin` (panel) | Tarjetas «Usuarios» y «Reseñas eliminadas» |
| `/me/reviews` | Las reseñas borradas dentro del plazo muestran «Recuperar» y la fecha límite |
| `BookForm` (admin) y `/store/inventory/propose` | Campo de portada con dos opciones: «Subir imagen» (con vista previa y reducción en el navegador) o «Dirección web» |
| `OfferList` (ficha del libro), `/me/reservations` y `/store/settings` | Dirección visible con «Ver en Google Maps» y «Cómo llegar» |
| `/me/storeApplication` | «Comprobar en Google Maps» bajo el campo de dirección (la configuración no permite cambiarla desde V2) |

## Service worker

`frontend/public/sw.js`, registrado solo cuando el usuario activa los avisos push. Escucha `push` (pide la notificación más reciente y la muestra) y `notificationclick` (abre o enfoca Bookia en la página del aviso). No guarda páginas en caché: no convierte Bookia en una app sin conexión.
