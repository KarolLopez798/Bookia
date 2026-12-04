# Validación de cierre de Bookia V3

**Fecha**: 2026-12-04 · **Entorno**: `npm run dev:memory` (base en memoria, sin Atlas) con Chrome, a 1280, 768 y 360 px. Escenarios de [quickstart.md](../quickstart.md).

## 1. Comprobaciones automáticas

| Comprobación | Resultado |
|---|---|
| `npm run lint` | Sin avisos; ningún archivo pasa de 300 líneas |
| `npm test` | En verde en los dos workspaces, con la cobertura por encima del 70 % |
| `npm run licenses` | Cumple la constitución; ninguna dependencia nueva en V3 |
| `npm run build` | Correcto |

## 2. Escenarios

| # | Escenario | Resultado |
|---|---|---|
| 1 | Gestión de usuarios | Correcto: impacto, desactivación, pérdida del acceso en la siguiente acción, reserva cancelada con motivo y reactivación |
| 2 | Último administrador | Correcto: `LAST_ADMIN` y `CANNOT_DISABLE_SELF`, también con operaciones simultáneas (pruebas) |
| 3 | Nombrar administrador | Correcto: la lectora entra al panel con la misma sesión y lo pierde al retirarle el rol |
| 4 | Avisos por correo y push | Correcto el 2026-12-02: suscripción real en Chrome y envío aceptado por Google. El 2026-12-04, el servicio push no contestó a Chrome en este equipo, tampoco sin el código de Bookia; desde entonces, la pantalla lo explica a los 20 s en lugar de esperar. No se ha visto la notificación del sistema en pantalla (Chrome automatizado no la muestra) |
| 5 y 6 | Recuperación y verificación | Correcto el 2026-12-02, recorrido en el navegador; después de añadir las reglas de propiedad, comprobado con las pruebas de integración |
| 7 | Portadas | Correcto: una foto de 3000 × 4000 px con ubicación se guarda en 600 × 800 px, 7 kB y sin ese dato; un archivo falso se rechaza; al sustituirla o quitarla, el archivo anterior desaparece |
| 8 | Restaurar y recuperar reseñas | Correcto: el promedio y los totales vuelven al valor anterior |
| 9 | Google Maps | Correcto: el usuario comprobó que los enlaces de las 4 librerías llevan a su sitio |
| 10 | Limpieza | `demo:purge` y `stores:rename` comprobados con pruebas sobre los datos de `seed:demo`. **Sin aplicar en la base real** |
| 11 | Origen | Correcto: desde otra web, leer, escribir y cerrar la sesión se bloquean, y la sesión sigue abierta |
| 12 | Cabeceras | Correcto con la compilación servida por Express: todas presentes, sin errores de CSP en la consola y sin poder mostrarse en un marco. El analizador público, cuando la web esté publicada |
| 13 | Propiedad | Correcto: consultas, cambios, borrados y agregaciones sin filtro sobre las 14 colecciones con regla |

## 3. Decisiones tomadas durante la implementación

- Una sola ruta de subida de portadas (`POST /covers`) para administración y librerías; la imagen se asocia al guardar el libro.
- Cambiar de rol no cierra la sesión: cada petición lee el rol de la base. Al nombrar administrador se cancelan sus reservas activas y se rechaza su solicitud de librería pendiente.
- Una reseña oculta por la moderación que su autor borra y recupera vuelve **oculta**: borrar y recuperar no sirve para saltarse la moderación.
- El registro de acciones deja de copiar el texto de las reseñas en cualquier acción, para que los 30 días de FR-028 se cumplan de verdad.
- Las 4 librerías de demostración pasan a tener datos públicos reales; su inventario sigue siendo de ejemplo. `demo:purge` las conserva salvo con `--with-stores`.

## 4. Pendiente: depende del usuario

| Qué | Para qué |
|---|---|
| Autorizar en Atlas: copia de la base y `migrate:v3 -- --apply` | Sin ella, las cuentas existentes aparecen sin confirmar y no pueden reservar ni reseñar si el correo está activo |
| Autorizar en Atlas `stores:rename -- --apply`, con la misma copia (T058) | Nombres y direcciones reales de las 4 librerías |
| Portadas de los libros reales que no la tienen (T059) | SC-010 |
| Cuenta de Brevo: clave y remitente verificado en `backend/.env` | Correos reales |
| `npm run vapid:keys` y copiar las claves en `backend/.env` | Avisos push |
| Usuario de permisos mínimos y lista de IP en Atlas (README § 6) | FR-040 |
| Publicar en el alojamiento y pasar el analizador de cabeceras | SC-013 |
