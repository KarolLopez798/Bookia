# Quickstart: validación de Bookia V3

**Feature**: [spec.md](./spec.md) · Contratos: [rest-api.md](./contracts/rest-api.md), [ui-routes.md](./contracts/ui-routes.md)

## Requisitos

- Node 24 y el proyecto instalado (`npm install` desde `bookia/`).
- Para probar en local no hace falta ningún servicio externo: `npm run dev:memory` usa `MAIL_TRANSPORT=console`, que escribe los correos (con sus enlaces) en el registro del servidor.
- Para probar los servicios reales, en `backend/.env` (nunca se versiona):
  - `MAIL_TRANSPORT=brevo`, `BREVO_API_KEY`, `MAIL_FROM` (remitente verificado en Brevo) y `APP_BASE_URL`.
  - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (se generan con `npm run vapid:keys`).
- `APP_BASE_URL` es también el único origen que acepta la API; en producción es obligatorio y debe ser https. `CORS_ORIGIN` admite otros, separados por comas.
- Antes de usar la base real: `npm run migrate:v3` (simula; `-- --apply` escribe, solo con autorización del usuario).

## Comprobaciones automáticas

```bash
npm run lint
npm test
npm run licenses
npm run build
```

`npm run licenses` debe seguir sin dependencias directas nuevas (research.md, § Restricción de partida).

## Escenarios de validación manual

Con `npm run dev:memory` y las cuentas de demostración que imprime al arrancar:

1. **Gestión de usuarios (historia 1)**: como administrador, en `/admin/users` busca «lectora», mira el impacto y desactiva la cuenta; en otra ventana con la lectora, su siguiente acción la saca de la sesión y su reserva aceptada aparece cancelada con motivo. Reactívala y vuelve a entrar.
2. **Último administrador (historias 1 y 6)**: intenta desactivarte y retirarte el rol como único administrador: el sistema lo impide.
3. **Nombrar administrador (historia 6)**: nombra administradora a la lectora; en su siguiente acción ve el panel. Retírale el rol y lo pierde.
4. **Avisos (historia 2)**: con la lectora, activa push en el perfil y concede el permiso; reserva un libro. La librería recibe el correo (en el registro) y, al aceptar, la lectora recibe la notificación del navegador y el correo. Desactiva el correo y repite: solo queda push y el aviso interno.
5. **Recuperación (historia 3)**: en `/forgotPassword` pide el enlace con un correo existente y con uno inexistente (mismo mensaje). Abre el enlace del registro, fija una contraseña nueva y entra; el enlace ya no sirve otra vez.
6. **Verificación (historia 3)**: registra una cuenta nueva; intenta reservar (bloqueado con explicación), abre el enlace del registro y reserva.
7. **Portadas (historia 5)**: como administrador, edita un libro, sube una foto JPG de un móvil (con ubicación GPS en sus metadatos) y guarda; la ficha la muestra y el archivo servido no contiene metadatos. Un PDF renombrado a `.jpg` se rechaza.
8. **Restauración (historia 7)**: elimina una reseña reportada desde Reportes y restáurala en `/admin/reviews/removed`; el promedio vuelve a contarla. Como autor, borra una reseña propia y recupérala en `/me/reviews`.
9. **Google Maps (historia 8)**: en la ficha de un libro con existencias, «Ver en Google Maps» abre la dirección de la librería y «Cómo llegar» abre la ruta.
10. **Limpieza (historia 9)**: `npm run demo:purge` (simulación) contra una copia de la base real lista lo que se borraría; se aplica solo con autorización.
11. **Origen (historia 10)**: con sesión iniciada, desde la consola de otra web, `fetch` a la API no puede leer la respuesta y un `POST` recibe 403 sin efecto. Desde Bookia todo funciona.
12. **Cabeceras (historia 10)**: con el build de producción servido por Express, `curl -I` a `/`, `/books` y `/api/books` muestra las cabeceras de V3-R13, un `<iframe>` de otro sitio no carga Bookia y la consola no muestra errores de CSP.
13. **Propiedad (historia 10)**: las pruebas de `ownerPolicy` consultan cada colección sin filtro con dos lectores y dos librerías, y cada uno obtiene solo lo suyo.
