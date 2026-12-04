# Feature Specification: Bookia V3: cuentas, avisos externos, portadas, mapas y restauración

**Feature Branch**: `003-bookia-v3`

**Created**: 2026-11-20

**Status**: Draft

**Input**: User description: "Bookia V3, ampliación de `002-bookia-v2`, en este orden: gestión de usuarios desde la aplicación; notificaciones por correo, SMS o push; recuperación de contraseña y verificación del correo; inicio de sesión con redes sociales; subir portadas como archivo; nombrar administradores desde la aplicación; restaurar reseñas eliminadas; ver la ubicación de las librerías en Google Maps con su dirección real; y la limpieza menor (marcar en las tareas de V1 lo que resolvió V2, retirar de la base real los datos de demostración y poner portada a los libros reales que no la tienen)." (conversación del 2026-11-20)

## Clarifications

### Session 2026-11-20

- Q: ¿En qué orden se entregan las funciones? → A: En el que indicó el usuario; las prioridades P1 a P3 de las historias lo reflejan.
- Q: ¿Qué decisiones de V2 cambian? → A: D4 (ahora también se suben archivos de portada), D10 (las reseñas eliminadas por el administrador se pueden restaurar) y D16 (los administradores se nombran desde la aplicación). El resto de reglas de V2 se conserva.
- Q: ¿Por qué canales externos se avisa? → A: Por correo y por notificaciones push del navegador; sin SMS.
- Q: ¿Con qué redes sociales se inicia sesión? → A: Solo con Google. **Sustituida el 2026-12-02**: V3 no incluye inicio de sesión con redes sociales.
- Q: ¿Cómo se muestra la ubicación de las librerías? → A: Con un enlace que abre la dirección en Google Maps; sin mapa dentro de Bookia.

### Session 2026-12-02

- Q: Al revisar el plan, ¿qué queda fuera? → A: La creación de cuentas y el inicio de sesión con Google (historia 4, FR-015 a FR-018 y SC-005). Sus números no se reutilizan, para que las demás referencias no cambien.

- Q: ¿Qué se añade al final? → A: Seguridad (historia 10): seguridad a nivel de fila en la base de datos, CORS que solo acepte lo que viene de la aplicación y cabeceras de seguridad en la página.
- Nota sobre la seguridad a nivel de fila: MongoDB, la base que exige la constitución, no la ofrece (es una función de bases como PostgreSQL). V3 da una protección equivalente aplicada por el servidor de Bookia a toda consulta, más permisos mínimos en la propia base.

### Session 2026-12-04

- Q: ¿Qué pasa con las 4 librerías de demostración? → A: Pasan a tener el nombre, la dirección, el horario y el teléfono públicos de librerías reales. Una de ellas, Librería Silfer, está en Xicotepec.
- Q: ¿Y el catálogo y el inventario de ejemplo? → A: Se quedan como están, porque Bookia es todavía una demostración escolar; el pie de la aplicación avisa de que las existencias y los precios son de ejemplo. La retirada de datos de demostración (FR-034, SC-010) queda disponible para antes de un uso real.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Gestionar las cuentas de usuario (Priority: P1)

El administrador consulta todas las cuentas con su nombre, correo, rol, estado y fecha de alta, las busca por nombre o correo y desactiva o reactiva una cuenta. Una cuenta desactivada no puede entrar y pierde el acceso en su siguiente acción.

**Why this priority**: Hoy desactivar una cuenta exige tocar la base de datos. Es la función que la V2 dejó fuera y la base para nombrar administradores (historia 6).

**Independent Test**: El administrador busca a un lector con una reserva aceptada y lo desactiva; el lector pierde el acceso en su siguiente acción, su reserva se cancela con motivo, la unidad vuelve a estar disponible y el registro de acciones muestra la desactivación. Al reactivarlo, puede volver a entrar.

**Acceptance Scenarios**:

1. **Given** un administrador, **When** abre la gestión de usuarios, **Then** ve el nombre, el correo, el rol, el estado y la fecha de alta de cada cuenta, paginados y sin contraseñas.
2. **Given** varias cuentas, **When** el administrador busca por parte del nombre o del correo, sin distinguir tildes ni mayúsculas, **Then** solo aparecen las que coinciden.
3. **Given** un lector activo con reservas pendientes o aceptadas, **When** el administrador lo desactiva tras confirmar el impacto, **Then** no puede iniciar sesión, pierde el acceso en su siguiente acción, sus reservas activas pasan a "cancelada" con motivo y las unidades retenidas se liberan.
4. **Given** una cuenta de librería activa, **When** el administrador la desactiva, **Then** su librería queda suspendida con las mismas reglas que una suspensión de V2 y los lectores afectados reciben aviso.
5. **Given** una cuenta desactivada, **When** el administrador la reactiva, **Then** puede volver a iniciar sesión con su contraseña; su librería, si la tenía, sigue suspendida hasta que el administrador la reactive.
6. **Given** un administrador, **When** intenta desactivarse a sí mismo o desactivar al último administrador activo, **Then** el sistema lo impide y explica el motivo.
7. **Given** un lector o una librería, **When** intenta acceder a la gestión de usuarios (aunque construya la petición a mano), **Then** el sistema lo impide.

---

### User Story 2 - Recibir avisos fuera de la aplicación (Priority: P1)

Además de las notificaciones internas de V2, cada persona recibe los avisos importantes por correo y, si lo acepta en su navegador, como notificación push. Desde su perfil elige qué canales quiere usar.

**Why this priority**: Las reservas tienen plazos (7 días para responder, días para recoger). Si el lector o la librería no abren la aplicación, se pierden las reservas.

**Independent Test**: Un lector con los avisos externos activados solicita una reserva; la librería recibe el aviso por el canal externo; al aceptarla, el lector recibe el suyo con el libro, la librería y la fecha límite. Si el lector desactiva el canal, deja de recibir avisos por él, pero las notificaciones internas siguen.

**Acceptance Scenarios**:

1. **Given** un evento que hoy genera una notificación interna (reserva solicitada, aceptada, rechazada, cancelada, vencida o recogida; solicitud de librería aprobada o rechazada; librería suspendida; precio revisado), **When** ocurre, **Then** el destinatario recibe también el aviso por cada canal externo que tenga activado, con el mismo contenido esencial y un enlace a la página correspondiente.
2. **Given** un usuario, **When** desactiva un canal en su perfil, **Then** deja de recibir avisos por ese canal y sigue recibiendo las notificaciones internas.
3. **Given** un canal externo que falla al enviar, **When** ocurre un evento, **Then** la operación que lo provocó se completa igualmente, la notificación interna se crea y el fallo queda registrado para reintentarlo.
4. **Given** un aviso externo, **When** llega, **Then** no incluye contraseñas, enlaces que inicien sesión por sí solos ni datos de otras personas más allá de los necesarios (por ejemplo, el nombre del libro y de la librería).
5. **Given** un usuario cuyo correo no está verificado, **When** ocurre un evento, **Then** no se le envían avisos por correo hasta que lo verifique (historia 3).
6. **Given** un usuario que activa las notificaciones push, **When** su navegador le pide permiso y lo concede, **Then** recibe los avisos en ese navegador; si lo deniega o el navegador no las admite, Bookia se lo explica y sigue avisando por correo.
7. **Given** un usuario con push activado en varios navegadores, **When** desactiva push en uno o cierra sesión en él, **Then** deja de recibirlos solo en ese navegador.

---

### User Story 3 - Recuperar la contraseña y verificar el correo (Priority: P1)

Quien olvidó su contraseña pide un enlace de recuperación a su correo y elige una contraseña nueva. Las cuentas nuevas reciben un correo para confirmar que la dirección es suya, y algunas acciones exigen haberla confirmado.

**Why this priority**: Sin recuperación, olvidar la contraseña obliga a crear otra cuenta y se pierden reservas, reseñas y favoritos. La verificación evita cuentas con correos ajenos y es necesaria para avisar por correo.

**Independent Test**: Un lector pide recuperar su contraseña, abre el enlace, fija una nueva y entra con ella; el enlace ya no sirve una segunda vez y las sesiones anteriores quedan cerradas. Una cuenta nueva sin verificar no puede reservar hasta abrir el enlace de verificación.

**Acceptance Scenarios**:

1. **Given** cualquier correo, **When** alguien pide recuperar la contraseña, **Then** ve siempre el mismo mensaje, exista o no la cuenta, y solo si existe y está activa se envía un enlace.
2. **Given** un enlace de recuperación válido, **When** la persona fija una contraseña que cumple la política, **Then** la contraseña cambia, el enlace deja de servir, las sesiones abiertas de esa cuenta se cierran y el bloqueo por intentos fallidos se reinicia.
3. **Given** un enlace de recuperación usado, caducado (más de 1 hora) o sustituido por uno más reciente, **When** se abre, **Then** el sistema explica que no es válido y ofrece pedir otro.
4. **Given** una cuenta recién registrada, **When** se crea, **Then** se envía un correo de verificación y la persona puede usar la aplicación, pero no reservar, publicar reseñas, reportarlas ni solicitar una cuenta de librería hasta verificarla.
5. **Given** una cuenta sin verificar, **When** abre el enlace de verificación (válido 24 horas), **Then** el correo queda verificado y las acciones bloqueadas se habilitan; desde el perfil puede pedir que se reenvíe.
6. **Given** muchas solicitudes de recuperación o de reenvío para el mismo correo, **When** superan un límite razonable, **Then** el sistema deja de enviar correos durante un tiempo sin revelar si la cuenta existe.

---

### User Story 4 - Retirada

Era «Iniciar sesión con Google». El usuario la dejó fuera de V3 el 2026-12-02.

---

### User Story 5 - Subir portadas como archivo (Priority: P2)

El administrador, al crear o editar un libro, y la librería, al proponer un título nuevo, pueden subir la imagen de la portada desde su equipo o su móvil además de indicar una dirección web.

**Why this priority**: Muchos libros locales no tienen portada en internet; hoy solo se puede enlazar una imagen ya publicada en otra parte.

**Independent Test**: El administrador edita un libro sin portada, sube una foto JPG de 1 MB y la ficha pública la muestra; un archivo PDF o de 10 MB se rechaza con un mensaje claro.

**Acceptance Scenarios**:

1. **Given** el formulario de un libro, **When** se sube una imagen JPG, PNG o WebP de hasta 5 MB, **Then** se ve una vista previa y, al guardar, la ficha, las tarjetas y el panel muestran esa portada.
2. **Given** un archivo de otro tipo, que no es una imagen real aunque lo parezca por su extensión o que supera 5 MB, **When** se intenta subir, **Then** el sistema lo rechaza con un mensaje claro y no guarda nada.
3. **Given** un libro con portada subida, **When** se sustituye por otra o por una dirección web, **Then** se muestra la nueva y la anterior deja de estar accesible.
4. **Given** un libro con portada subida, **When** se elimina el libro, **Then** su archivo de portada también se elimina.
5. **Given** una portada subida de cualquier tamaño y proporción, **When** se muestra, **Then** se ve con la proporción de una portada y sin deformarse, y se sirve en un tamaño adecuado para tarjetas y fichas.
6. **Given** una librería, **When** intenta cambiar la portada de un libro que ya existe en el catálogo, **Then** el sistema lo impide (la ficha global sigue siendo del administrador, D6).

---

### User Story 6 - Nombrar y retirar administradores (Priority: P2)

Desde la gestión de usuarios, un administrador convierte una cuenta de lector en administradora o devuelve un administrador al rol de lector.

**Why this priority**: Hoy solo hay un administrador, creado en la instalación. Si se pierde su acceso o hace falta repartir el trabajo, no hay forma de nombrar otro desde la aplicación.

**Independent Test**: Un administrador nombra administradora a una lectora; ella entra al panel en su siguiente acción. Después se le retira el rol y pierde el acceso al panel en su siguiente acción; ambas acciones quedan en el registro.

**Acceptance Scenarios**:

1. **Given** un lector activo con el correo verificado, **When** un administrador lo nombra administrador tras confirmar, **Then** su rol cambia, accede al panel en su siguiente acción y la acción queda registrada.
2. **Given** una cuenta de librería, **When** un administrador intenta nombrarla administradora, **Then** el sistema lo impide (una cuenta tiene un solo rol).
3. **Given** un administrador, **When** otro administrador le retira el rol, **Then** pasa a ser lector, pierde el acceso al panel en su siguiente acción y la acción queda registrada.
4. **Given** un único administrador activo, **When** intenta retirarse el rol a sí mismo, **Then** el sistema lo impide.
5. **Given** que retirar el rol a un administrador puede dejar el panel sin nadie, **When** solo queda uno activo, **Then** nadie puede retirárselo.

---

### User Story 7 - Restaurar reseñas eliminadas (Priority: P3)

El administrador consulta las reseñas que eliminó en la moderación y puede restaurarlas si se equivocó. El autor de una reseña que la borró puede recuperarla durante un tiempo.

**Why this priority**: Corrige errores de moderación y borrados accidentales, pero es poco frecuente.

**Independent Test**: El administrador elimina una reseña reportada, la restaura desde la lista de eliminadas y vuelve a contar en el promedio; el autor borra una reseña propia y la recupera desde «Mis reseñas».

**Acceptance Scenarios**:

1. **Given** una reseña eliminada por el administrador a partir de V3, **When** el administrador la restaura, **Then** vuelve a mostrarse con su texto, su calificación y su fecha original, el promedio, los usuarios contados y el total de reseñas del libro se recalculan, y la acción queda registrada.
2. **Given** una reseña borrada por su autor hace menos de 30 días, **When** el autor la recupera desde «Mis reseñas», **Then** vuelve a mostrarse y a contar en los cálculos.
3. **Given** una reseña borrada por su autor, **When** el administrador intenta restaurarla, **Then** el sistema lo impide: solo su autor puede recuperarla.
4. **Given** una reseña borrada por su autor hace más de 30 días, **When** se intenta recuperar, **Then** el sistema lo impide y su texto ya no se conserva.
5. **Given** una reseña restaurada cuyo libro ya no existe, **When** se intenta restaurar, **Then** el sistema lo impide y lo explica.

---

### User Story 8 - Ver la ubicación de una librería en Google Maps (Priority: P3)

En la ficha de un libro y en los datos de cada librería, el lector abre la dirección real de la librería en Google Maps y desde ahí obtiene la ruta para llegar.

**Why this priority**: Ayuda a recoger las reservas, pero la dirección escrita ya permite llegar.

**Independent Test**: En la ficha de un libro con existencias, el lector pulsa «Ver en Google Maps» en una librería y Google Maps se abre con su dirección en Huauchinango; desde ahí obtiene la ruta.

**Acceptance Scenarios**:

1. **Given** una librería con su dirección, **When** el lector pulsa «Ver en Google Maps», **Then** se abre Google Maps (la aplicación en el móvil, si la tiene, o la web) buscando esa dirección, completada con la ciudad y el estado si no los incluye.
2. **Given** el enlace de una librería, **When** el lector pide «Cómo llegar», **Then** se abre Google Maps con la librería como destino de la ruta.
3. **Given** una librería, **When** cambia su dirección en su configuración, **Then** el enlace usa la nueva dirección.
4. **Given** una librería al registrar o cambiar su dirección, **When** escribe la dirección, **Then** puede abrirla en Google Maps para comprobar que la encuentra antes de guardar.
5. **Given** la dirección escrita, **When** se muestra el enlace, **Then** la dirección sigue visible como texto, para quien no quiera o no pueda abrir Google Maps.

---

### User Story 9 - Limpiar los datos y la documentación (Priority: P3)

El equipo deja la base real sin datos de demostración, completa las portadas de los libros reales y pone al día la documentación de V1.

**Why this priority**: No añade funciones, pero deja la plataforma lista para usarse en público.

**Independent Test**: Tras la limpieza, la base real no contiene la librería ni los libros de demostración, todos los libros reales tienen portada y la lista de tareas de V1 no muestra como pendiente nada que V2 resolvió.

**Acceptance Scenarios**:

1. **Given** la lista de tareas de V1, **When** se revisa, **Then** cada tarea resuelta por V2 está marcada con la referencia a dónde se resolvió, y las descartadas indican la decisión que las descartó.
2. **Given** la base real con datos de demostración, **When** se ejecuta la limpieza con autorización expresa del usuario, **Then** desaparecen la librería y los libros de demostración y sus datos relacionados, se conserva todo lo demás, y antes se hace una copia de seguridad.
3. **Given** los 10 libros reales sin portada, **When** se completa la limpieza, **Then** cada uno tiene una portada, enlazada o subida (historia 5), revisada por el usuario.

---

### User Story 10 - Reforzar la seguridad (Priority: P3)

Los datos personales y los de cada librería quedan protegidos por una regla de propiedad que se aplica a toda consulta, la API solo acepta peticiones de navegador que vengan de Bookia y la página se sirve con las cabeceras de seguridad que protegen a quien la visita.

**Why this priority**: V2 ya comprueba los permisos en cada ruta. Esta historia añade una segunda barrera por si una ruta futura olvida hacerlo, y se hace al final para cubrir también todo lo que añade V3.

**Independent Test**: Una consulta de prueba que olvida filtrar por dueño solo devuelve los datos de la persona con sesión; un formulario publicado en otra web no consigue modificar nada en Bookia, aunque el visitante tenga la sesión abierta; y un análisis de la página publicada encuentra todas las cabeceras de FR-039.

**Acceptance Scenarios**:

1. **Given** un lector con sesión, **When** una operación del servidor lee, cambia o borra reservas, favoritos, notificaciones, solicitudes o ajustes sin indicar de quién son, **Then** solo alcanza los suyos.
2. **Given** una librería con sesión, **When** una operación del servidor lee reservas o cambia inventario sin indicar de qué librería son, **Then** solo alcanza los de su librería.
3. **Given** un visitante sin sesión, **When** una operación intenta acceder a datos con dueño, **Then** no obtiene nada, y el contenido público (catálogo, ofertas, reseñas visibles) se sigue viendo.
4. **Given** una tarea interna que necesita datos de varias personas (avisar a la librería de una reserva, vencer reservas, calcular promedios), **When** se ejecuta, **Then** funciona porque está declarada expresamente como interna.
5. **Given** una página de otro sitio, **When** intenta leer la API desde el navegador de alguien con sesión, **Then** el navegador no le entrega la respuesta.
6. **Given** una página de otro sitio, **When** intenta crear, cambiar o borrar algo en la API, **Then** la API rechaza la petición sin ejecutarla.
7. **Given** la página publicada, **When** se carga cualquier ruta, **Then** llega con las cabeceras de seguridad, no se puede mostrar dentro de un marco de otro sitio y sigue funcionando completa (portadas, fuentes, avisos push y enlaces a Google Maps).

---

### Edge Cases

- El administrador desactiva una cuenta mientras esta tiene una sesión abierta en otro dispositivo: pierde el acceso en su siguiente acción, igual que en V2 al cambiar la contraseña.
- Se desactiva una cuenta con una solicitud de librería pendiente: la solicitud se rechaza con motivo.
- Dos administradores se retiran el rol entre sí a la vez y son los dos últimos: solo una de las dos operaciones tiene efecto y siempre queda al menos un administrador activo.
- Un enlace de recuperación se abre después de que la cuenta fue desactivada: no permite cambiar la contraseña.
- Una persona pide la recuperación con un correo con otras mayúsculas o espacios: se trata como el mismo correo.
- Se sube como portada un archivo con extensión de imagen pero contenido distinto, o una imagen con datos ocultos: se rechaza o se limpia antes de guardarla.
- La dirección de una librería contiene caracteres especiales (#, acentos, «s/n»): el enlace la codifica para que Google Maps reciba el texto exacto.
- Un canal externo de avisos acumula fallos: los reintentos tienen un límite y no bloquean la aplicación.
- Una reseña eliminada se restaura mientras su autor tiene otra más reciente del mismo libro: el promedio sigue contando solo la más reciente de ese autor (D11).
- Una petición de escritura llega sin indicar su origen: se acepta, porque los navegadores siempre lo indican al escribir desde otro sitio; la sesión y los permisos se siguen exigiendo.
- Una operación acumulada (totales, promedios) recorre datos con dueño: la regla de propiedad también se aplica, salvo que esté declarada como interna.
- El administrador necesita ver datos de todos en su panel: la regla le permite el acceso, y sus rutas siguen exigiendo el rol.
- El origen permitido está mal configurado en producción: el servidor no arranca y explica qué falta, en lugar de aceptar cualquier origen.

## Requirements *(mandatory)*

### Functional Requirements

**Gestión de usuarios (historia 1)**

- **FR-001**: El administrador MUST poder listar todas las cuentas con nombre, correo, rol, estado, verificación del correo y fecha de alta, con paginación de 20 y búsqueda por nombre o correo sin distinguir tildes ni mayúsculas.
- **FR-002**: El administrador MUST poder desactivar y reactivar cuentas, con una confirmación que muestre el impacto (reservas activas, librería y solicitud pendiente afectadas).
- **FR-003**: Desactivar una cuenta MUST cerrar todas sus sesiones, cancelar con motivo sus reservas activas de lector, rechazar su solicitud de librería pendiente y, si es una cuenta de librería, suspender su librería con las reglas de D7.
- **FR-004**: El sistema MUST impedir que un administrador se desactive a sí mismo y que quede sin ningún administrador activo.
- **FR-005**: Cada desactivación y reactivación MUST quedar en el registro de acciones con el actor, la cuenta afectada y la fecha y hora.

**Avisos externos (historia 2)**

- **FR-006**: Cada evento que hoy genera una notificación interna MUST enviarse además por los canales externos que el destinatario tenga activados.
- **FR-007**: Los canales externos son el correo y las notificaciones push del navegador. Cada usuario MUST poder activar o desactivar cada uno desde su perfil. Por defecto, el correo está activado para las cuentas verificadas y push está desactivado hasta que el usuario lo activa y concede el permiso en su navegador; push se gestiona por navegador.
- **FR-008**: El fallo de un canal externo MUST NOT impedir ni deshacer la operación que generó el aviso; los envíos fallidos MUST reintentarse un número limitado de veces y registrarse.
- **FR-009**: Los avisos externos MUST incluir solo los datos necesarios y un enlace a la página de Bookia correspondiente; MUST NOT iniciar sesión por sí solos.

**Recuperación de contraseña y verificación del correo (historia 3)**

- **FR-010**: Cualquier persona MUST poder pedir un enlace de recuperación indicando su correo; la respuesta MUST ser idéntica exista o no la cuenta.
- **FR-011**: Los enlaces de recuperación MUST ser de un solo uso, caducar a la hora y anular los anteriores de la misma cuenta. Usarlo MUST cambiar la contraseña, cerrar todas las sesiones y reiniciar el bloqueo por intentos fallidos.
- **FR-012**: Las cuentas nuevas con contraseña MUST recibir un correo de verificación con un enlace válido 24 horas, que se puede reenviar desde el perfil.
- **FR-013**: Una cuenta sin verificar MUST NOT poder reservar, publicar o reportar reseñas ni solicitar una cuenta de librería, y MUST ver un aviso que explique cómo verificarla.
- **FR-014**: Las solicitudes de recuperación y de reenvío MUST limitarse por correo y por origen para impedir el envío masivo.

**FR-015 a FR-018**: retirados con la historia 4.

**Portadas como archivo (historia 5)**

- **FR-019**: El administrador (ficha global) y la librería (al proponer un título nuevo) MUST poder subir una portada JPG, PNG o WebP de hasta 5 MB, como alternativa a la dirección web.
- **FR-020**: El sistema MUST comprobar que el archivo es realmente una imagen de un tipo admitido, eliminar sus metadatos y guardarla en un tamaño adecuado para la web.
- **FR-021**: Al sustituir la portada o eliminar el libro, el archivo anterior MUST dejar de estar accesible y eliminarse.
- **FR-022**: Las portadas subidas MUST servirse desde un origen permitido por la política de seguridad de contenidos de Bookia.

**Administradores (historia 6)**

- **FR-023**: Un administrador MUST poder nombrar administrador a un lector activo con el correo verificado y retirar el rol a otro administrador, con confirmación.
- **FR-024**: El sistema MUST garantizar, incluso ante operaciones simultáneas, que siempre quede al menos un administrador activo.
- **FR-025**: Un cambio de rol MUST surtir efecto en la siguiente acción del afectado y quedar en el registro de acciones.

**Restauración de reseñas (historia 7)**

- **FR-026**: Las reseñas que el administrador elimine a partir de V3 MUST conservarse de forma que pueda restaurarlas; MUST seguir sin mostrarse ni contar mientras estén eliminadas.
- **FR-027**: El administrador MUST poder listar las reseñas eliminadas por la moderación y restaurarlas; la restauración MUST quedar registrada.
- **FR-028**: El autor MUST poder recuperar una reseña que borró durante 30 días; pasado ese plazo su texto MUST eliminarse de forma definitiva.
- **FR-029**: Tras cualquier restauración, el promedio, los usuarios contados y el total de reseñas MUST recalcularse con las reglas de V2 (FR-042 a FR-046 de V2).

**Ubicación en Google Maps (historia 8)**

- **FR-030**: Cada librería MUST ofrecer, junto a su dirección escrita, un enlace «Ver en Google Maps» y otro «Cómo llegar», en la ficha del libro y en los datos de la librería, construidos a partir de su dirección real completada con la ciudad y el estado.
- **FR-031**: Los enlaces MUST abrirse fuera de Bookia, sin enviar a Google datos del usuario más allá de la dirección de la librería, y sin necesitar clave ni cuenta de Google.
- **FR-032**: Al registrar o cambiar su dirección (solicitud de librería y configuración), la librería MUST poder abrir la dirección escrita en Google Maps para comprobarla antes de guardar.

**Limpieza (historia 9)**

- **FR-033**: Toda escritura en la base real MUST hacerse con autorización expresa del usuario, después de una simulación y de una copia de seguridad.
- **FR-034**: La retirada de datos de demostración MUST eliminar también sus datos relacionados (inventario, reservas, reseñas, favoritos y notificaciones) y quedar registrada.

**Seguridad (historia 10)**

- **FR-035**: Toda lectura, cambio o borrado de datos con dueño (reservas, favoritos, notificaciones, solicitudes de librería, enlaces de un solo uso, suscripciones push y avisos externos) hecho al atender una petición MUST limitarse automáticamente a los del usuario o la librería con sesión, aunque la operación no lo indique. En las ofertas y las reseñas, que son públicas, la regla MUST limitar los cambios y los borrados.
- **FR-036**: Si al atender una petición no hay identidad o no se puede determinar el dueño, la regla MUST denegar. Las operaciones que necesiten datos de varios dueños MUST declararse expresamente como internas, y esas declaraciones MUST poder listarse y revisarse.
- **FR-037**: La API MUST permitir el acceso desde el navegador únicamente a los orígenes configurados de Bookia, nunca a cualquiera, y en producción MUST negarse a arrancar sin un origen https válido.
- **FR-038**: La API MUST rechazar, sin ejecutarla, toda petición que modifique datos y declare un origen distinto de los permitidos.
- **FR-039**: La página y la API MUST enviar estas cabeceras de seguridad: política de contenidos, HTTPS obligatorio, prohibición de mostrarse en marcos, prohibición de adivinar tipos de archivo, no revelar la dirección visitada a otros sitios, permisos del navegador limitados a los que Bookia usa y aislamiento de ventanas. Las respuestas de la API con datos personales MUST NOT guardarse en cachés.
- **FR-040**: La cuenta con la que Bookia se conecta a la base real MUST tener solo los permisos que necesita y MUST NOT poder modificar ni borrar el registro de acciones.

### Key Entities *(include if feature involves data)*

- **Usuario** (amplía V2): añade si su correo está verificado y cuándo, y sus preferencias de canales de aviso. Su rol puede cambiar entre lector y administrador desde la aplicación.
- **Enlace de un solo uso**: recuperación de contraseña o verificación del correo; pertenece a un usuario, tiene un propósito, una caducidad y se invalida al usarse. Nunca se guarda en claro.
- **Envío de aviso externo**: canal (correo o push), destinatario, evento de origen, estado (pendiente, enviado, fallido) e intentos.
- **Suscripción push**: navegador del usuario que aceptó recibir avisos push, con la fecha de alta; se elimina al desactivarla, al cerrar sesión en ese navegador o cuando el navegador la invalida.
- **Portada subida**: archivo de imagen asociado a un libro, con su tipo, tamaño y fecha; sustituye o complementa la dirección web de V2.
- **Reseña** (amplía V2): distingue la eliminada por moderación (restaurable) de la borrada por su autor (recuperable 30 días por él).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: El administrador desactiva o reactiva una cuenta en menos de 1 minuto desde que abre la gestión de usuarios, y la cuenta desactivada pierde el acceso en su siguiente acción en el 100 % de los casos.
- **SC-002**: El 95 % de los avisos externos llega al destinatario en menos de 5 minutos desde el evento.
- **SC-003**: Una persona que olvidó su contraseña vuelve a entrar en menos de 3 minutos desde que pide el enlace.
- **SC-004**: El 100 % de las acciones que exigen correo verificado se bloquean para cuentas sin verificar, incluso con peticiones manipuladas.
- **SC-006**: Una portada subida aparece en la ficha del libro en menos de 10 segundos y nunca se acepta un archivo que no sea una imagen admitida.
- **SC-007**: Nunca hay menos de un administrador activo, incluso con cambios simultáneos.
- **SC-008**: Tras restaurar o recuperar una reseña, el promedio y los totales coinciden al 100 % con el recálculo a partir de las reseñas válidas.
- **SC-009**: El 100 % de las librerías muestra su dirección escrita y los enlaces a Google Maps, y al abrirlos Google Maps encuentra la dirección de las librerías reales.
- **SC-010**: Tras la limpieza, la base real no contiene ningún dato de demostración y todos los libros reales tienen portada.
- **SC-011**: El 100 % de las colecciones con dueño tiene la regla de propiedad activa, y ninguna prueba que omite el filtro a propósito obtiene o cambia un dato ajeno.
- **SC-012**: El 100 % de las peticiones de escritura con un origen ajeno se rechaza sin efecto.
- **SC-013**: La página publicada obtiene una calificación A o superior en un analizador público de cabeceras de seguridad.

## Assumptions

- Se conservan todas las reglas de V2 que no se contradicen aquí, incluidas las de seguridad, los roles, el registro de acciones inmutable y las bajas con confirmación del impacto.
- Las cuentas existentes antes de V3 se consideran verificadas para no bloquear a los usuarios actuales; la verificación se exige a las cuentas nuevas con contraseña.
- Las reseñas que el administrador eliminó antes de V3 ya no existen y no se pueden restaurar; las borradas por su autor antes de V3 ya no conservan su texto.
- Los servicios externos (envío de correo y push del navegador) se usan en planes gratuitos o de bajo costo y sus credenciales se configuran por variables de entorno; su coste se documenta en el plan. Los enlaces a Google Maps no necesitan clave ni cuenta.
- La dirección que registra cada librería es su dirección real; las librerías de demostración se retiran en la historia 9.
- CORS es una regla que aplican los navegadores: impide que otras webs usen la sesión de un visitante, pero no que un programa llame a la API. De eso protegen la sesión, los roles y los límites de intentos.
- **Fuera de alcance**: cambiar a una base de datos relacional; avisos por SMS; creación de cuentas e inicio de sesión con Google u otras redes sociales; mapa incrustado o mapa general de librerías; pagos, carrito y envíos; aplicación móvil nativa; chat entre lectores y librerías; subir archivos distintos de las portadas; restaurar cuentas o libros eliminados.
