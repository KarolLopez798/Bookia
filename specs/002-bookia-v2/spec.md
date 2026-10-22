# Feature Specification: Bookia V2: lectores, librerías, reservas, reseñas y moderación

**Feature Branch**: `002-bookia-v2`

**Created**: 2026-10-22

**Status**: Draft

**Input**: User description: "Bookia V2, evolución de `001-book-catalog-stores`. Plataforma para buscar y conseguir libros en librerías locales de Huauchinango, Puebla. Roles: Lector (registro público), Librería (cuenta por solicitud aprobada) y Administrador (solo mediante la instalación). Catálogo con búsqueda, filtros y ficha completa; inventario y precios por librería; reservas con aceptación atómica y vencimiento; notificaciones internas; favoritos y Populares; reseñas con historial y Mejor calificados; reportes y moderación; panel de administración con registro de acciones." (texto completo en la conversación de planificación del 2026-10-22)

## Clarifications

### Session 2026-10-22

Decisiones aprobadas por el usuario durante la auditoría de V1 (D1 a D16):

- Q: ¿Cómo se identifica internamente al lector? → A: Se mantiene el rol «usuario registrado» de V1 y se presenta como «Lector»; se añade el rol «Librería» (D2).
- Q: ¿Qué ocurre con el precio de referencia del libro? → A: Pasa a ser opcional y no se muestra como precio de venta; cada librería fija obligatoriamente su propio precio (D3).
- Q: ¿Cómo se obtiene la portada? → A: Mediante una dirección web segura opcional; si falta, se muestra una portada genérica. No se suben archivos (D4).
- Q: ¿Cómo se solicita una cuenta de librería? → A: La persona se registra como lector y envía la solicitud desde su perfil; al aprobarse, la cuenta pasa a ser de librería y se crea su establecimiento. Las tiendas de V1 quedan sin propietario hasta que el administrador las asigne o las retire (D5).
- Q: ¿Quién edita la ficha global de un libro? → A: Solo el administrador. Cada librería edita su ficha local y puede añadir títulos nuevos tras la comprobación de duplicados (D6).
- Q: ¿Qué pasa con las reservas al suspender una librería? → A: Sus solicitudes pendientes se rechazan; las aceptadas siguen vigentes hasta su recogida o vencimiento, y la librería solo puede confirmar recogidas. Se conserva el historial y se avisa a los lectores afectados (D7).
- Q: ¿Cómo se eliminan las reseñas? → A: Si las borra su autor, se retiran de forma definitiva para el público y los cálculos, sin restauración. Si las elimina el administrador, desaparecen por completo y su decisión queda registrada sin el texto de la reseña (D10).
- Q: ¿Cuál es la reseña más reciente de un usuario? → A: La de fecha de publicación más reciente; editar una reseña no cambia su posición (D11).
- Q: ¿Qué motivos de reporte hay? → A: Insultos o acoso; spam o publicidad; contenido ofensivo o discriminatorio; información posiblemente falsa; no trata sobre el libro o revela el final sin aviso; Otro, con descripción obligatoria (D12).
- Q: ¿Qué plazos tienen las reservas? → A: Cada librería define su plazo de recogida entre 1 y 14 días (3 por defecto). Una solicitud pendiente vence a los 7 días sin respuesta (D13).
- Q: ¿Quién puede cancelar? → A: El lector, mientras la reserva esté pendiente o aceptada. La librería, solo las aceptadas y con motivo obligatorio (D14).
- Q: ¿Se mantienen los límites de V1? → A: Sí: bloqueo de 15 minutos tras 5 intentos fallidos, un máximo de 5 reservas activas por lector y una sola reserva activa por libro y librería (D15).
- Q: ¿Se pueden nombrar administradores desde la aplicación? → A: No; el administrador se crea durante la instalación (D16).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Registrarse, iniciar sesión y gestionar el perfil (Priority: P1)

Una persona crea su cuenta de lector con nombre, correo y contraseña, inicia y cierra sesión, y desde su perfil consulta los datos de su cuenta y cambia su nombre visible o su contraseña. La navegación muestra solo las opciones de su rol.

**Why this priority**: Todas las funciones personales (favoritos, reservas, reseñas, solicitudes de librería) dependen de tener una cuenta y de que los permisos de cada rol se respeten.

**Independent Test**: Registrar una cuenta, cerrar sesión, volver a entrar, cambiar el nombre y la contraseña, y comprobar que la sesión antigua deja de servir y que el menú solo ofrece las opciones del lector.

**Acceptance Scenarios**:

1. **Given** un correo no registrado, **When** la persona se registra con nombre, correo válido y una contraseña que cumple la política, **Then** se crea una cuenta de lector con la sesión iniciada, aunque la petición intente indicar otro rol.
2. **Given** un correo ya registrado (con otras mayúsculas), **When** alguien intenta registrarse con él, **Then** el sistema lo rechaza con un mensaje claro.
3. **Given** credenciales incorrectas, **When** la persona intenta iniciar sesión, **Then** ve un mensaje genérico que no revela si el correo existe; tras 5 intentos fallidos seguidos, la cuenta queda bloqueada 15 minutos.
4. **Given** un lector con sesión, **When** cambia su contraseña indicando la actual, **Then** el cambio se guarda y las demás sesiones abiertas de esa cuenta dejan de ser válidas.
5. **Given** un lector con sesión, **When** intenta cambiar su contraseña con una contraseña actual incorrecta, **Then** el sistema lo rechaza y no cambia nada.
6. **Given** un lector, **When** intenta modificar los datos de otra cuenta o acceder a funciones de librería o de administración (aunque construya la petición a mano), **Then** el sistema lo impide.
7. **Given** un lector con sesión, **When** abre el menú, **Then** ve Inicio, Categorías, Mejor calificados, Populares, Favoritos, Reservas y Perfil, y ninguna opción exclusiva de librerías o administradores.

---

### User Story 2 - Explorar el catálogo y consultar la ficha de un libro (Priority: P1)

Cualquier persona, con o sin sesión, entra en la página principal, busca por título o autor, elige una categoría, filtra por autor, disponibilidad y rango de precios, y abre la ficha de un libro con portada, datos, calificación, reseñas y disponibilidad y precio en cada librería.

**Why this priority**: Saber dónde conseguir un libro y a qué precio es la razón de ser de Bookia.

**Independent Test**: Sin iniciar sesión, buscar un libro, aplicar filtros, abrir su ficha y ver las librerías con existencias y su precio; abrir un libro sin existencias y ver el aviso correspondiente.

**Acceptance Scenarios**:

1. **Given** la página principal, **When** una persona la abre, **Then** ve la barra de búsqueda, un selector de categorías y las secciones Mejor calificados, Populares y Novedades.
2. **Given** un catálogo que contiene "Cien años de soledad", **When** se busca "cien anos" o "GARCIA MARQUEZ", **Then** el libro aparece en los resultados.
3. **Given** libros con existencias y sin ellas, **When** se filtra por disponibilidad, **Then** solo aparecen los que tienen al menos una unidad disponible en alguna librería activa; sin ese filtro, los agotados aparecen con un aviso claro de no disponibilidad.
4. **Given** libros con precios distintos en varias librerías, **When** se filtra por un rango de precios, **Then** solo aparecen los libros con al menos una oferta dentro del rango.
5. **Given** un libro con existencias en dos librerías, **When** se abre su ficha, **Then** se ven la portada (o una genérica), la descripción, los autores, la categoría, el ISBN si existe, el promedio de calificación, el número de usuarios que cuentan para él, las reseñas y cada librería con su precio, sus unidades disponibles y la opción de reservar.
6. **Given** un libro sin existencias en ninguna librería, **When** se abre su ficha, **Then** se informa de que actualmente no hay existencias.
7. **Given** una búsqueda o un filtro sin resultados, **When** se muestra la página, **Then** aparece un estado vacío que sugiere limpiar los filtros o explorar las categorías.

---

### User Story 3 - Solicitar una cuenta de librería y gestionar su inventario (Priority: P1)

Un lector solicita convertir su cuenta en cuenta de librería indicando los datos del establecimiento. Tras la aprobación del administrador, la librería gestiona sus existencias, sus precios, su ficha local de cada libro y su plazo de recogida, y añade al catálogo global títulos que todavía no existen, con la ayuda de la detección de duplicados.

**Why this priority**: Sin librerías que mantengan sus propios inventarios no hay disponibilidad real ni reservas.

**Independent Test**: Un lector envía una solicitud, el administrador la aprueba, la librería añade un libro existente a su inventario con stock y precio, propone un título nuevo sin ISBN y recibe un aviso de posible duplicado, y otra librería no puede ver ni tocar ese inventario.

**Acceptance Scenarios**:

1. **Given** un lector sin solicitudes en curso, **When** envía una solicitud con el nombre, la dirección, el horario y el teléfono del establecimiento, **Then** queda en estado "pendiente" y el lector la ve en su perfil.
2. **Given** una solicitud pendiente, **When** el administrador la aprueba, **Then** la cuenta pasa a ser de librería, se crea su establecimiento con el plazo de recogida por defecto y el solicitante recibe una notificación.
3. **Given** una solicitud pendiente, **When** el administrador la rechaza indicando el motivo, **Then** el solicitante ve el rechazo y el motivo, y su cuenta sigue siendo de lector.
4. **Given** una librería activa, **When** añade un libro del catálogo con 5 unidades y un precio de $189.00, **Then** la ficha pública del libro muestra esa librería con 5 unidades y ese precio.
5. **Given** una librería que propone un título nuevo con un ISBN ya registrado, **When** lo envía, **Then** el sistema no crea un duplicado y le ofrece añadir el libro existente a su inventario.
6. **Given** una librería que propone un título sin ISBN cuyo título y autor coinciden con uno existente, **When** lo envía, **Then** el sistema le muestra las posibles coincidencias y le deja elegir una o confirmar que es un libro distinto; nunca fusiona libros por su cuenta.
7. **Given** una librería, **When** edita la descripción local o el estado del ejemplar en su ficha, **Then** la ficha global y la de las demás librerías no cambian.
8. **Given** dos librerías A y B, **When** A intenta consultar o modificar el inventario, los precios, las reservas o los datos privados de B (incluso con peticiones manipuladas), **Then** el sistema lo impide.
9. **Given** una librería, **When** define un plazo de recogida de 5 días, **Then** las reservas que acepte a partir de ese momento usan ese plazo.

---

### User Story 4 - Reservar un libro y gestionar las reservas (Priority: P1)

Un lector solicita reservar un libro en una librería concreta. La librería acepta o rechaza la solicitud; al aceptarla se retiene una unidad y empieza a correr el plazo de recogida. El lector o la librería pueden cancelar según las reglas, la librería confirma la recogida y las reservas no recogidas vencen solas. Lector y librería reciben notificaciones internas de cada cambio.

**Why this priority**: Convierte "saber dónde está" en "asegurarme de que me lo guardan", que es el principal valor para el lector y para la librería.

**Independent Test**: Con un libro con 1 unidad en una librería, dos lectores solicitan reservarlo; la librería acepta ambas a la vez y solo una se acepta; el lector aceptado ve el plazo de recogida y la notificación; la librería confirma la recogida y el stock baja en una unidad.

**Acceptance Scenarios**:

1. **Given** un libro con 2 unidades disponibles en una librería, **When** un lector solicita reservarlo, **Then** se crea una reserva "pendiente" y las unidades disponibles siguen siendo 2.
2. **Given** una reserva pendiente y unidades disponibles, **When** la librería la acepta, **Then** pasa a "aceptada", se retiene una unidad, se fija la fecha límite de recogida según el plazo de la librería y el lector recibe una notificación.
3. **Given** una única unidad disponible y dos reservas pendientes, **When** la librería acepta las dos a la vez, **Then** solo una pasa a "aceptada" y la otra sigue pendiente con un aviso de que no hay existencias suficientes; nunca hay más unidades retenidas que stock.
4. **Given** una reserva pendiente, **When** la librería la rechaza, **Then** pasa a "rechazada" y el lector recibe una notificación.
5. **Given** una reserva pendiente o aceptada, **When** el lector la cancela, **Then** pasa a "cancelada" y, si estaba aceptada, la unidad vuelve a estar disponible.
6. **Given** una reserva aceptada, **When** la librería la cancela, **Then** el sistema exige un motivo, la reserva pasa a "cancelada", la unidad se libera y el lector ve el motivo.
7. **Given** una reserva aceptada, **When** la librería confirma la recogida, **Then** pasa a "recogida", el stock se reduce en una unidad de forma definitiva y la retención desaparece.
8. **Given** una reserva aceptada no recogida, **When** llega su fecha límite, **Then** pasa automáticamente a "vencida", se libera la unidad y lector y librería reciben una notificación.
9. **Given** una reserva pendiente sin respuesta, **When** pasan 7 días, **Then** pasa a "vencida" sin afectar al stock.
10. **Given** una reserva en un estado final, **When** alguien intenta aceptarla, rechazarla, cancelarla o confirmarla de nuevo, **Then** el sistema lo impide y el stock no cambia.
11. **Given** un lector con 5 reservas activas, o con una reserva activa del mismo libro en la misma librería, **When** solicita otra, **Then** el sistema lo impide y le explica el motivo.
12. **Given** un visitante sin sesión, **When** pulsa "reservar", **Then** se le invita a iniciar sesión o registrarse.

---

### User Story 5 - Guardar favoritos y consultar Populares (Priority: P2)

Un lector marca libros como favoritos, los consulta en su lista y los quita cuando quiere. Cualquier persona consulta el ranking Populares, ordenado por el número de favoritos activos.

**Why this priority**: Da al lector una forma de recordar libros y alimenta el ranking Populares de la página principal.

**Independent Test**: Tres lectores marcan como favoritos dos libros; Populares los muestra en el orden correcto y, ante un empate, por orden alfabético de título; uno de ellos quita su favorito y el ranking se actualiza.

**Acceptance Scenarios**:

1. **Given** un lector con sesión, **When** marca un libro como favorito, **Then** aparece en su lista de favoritos y el icono lo refleja.
2. **Given** un libro en favoritos, **When** el lector lo desmarca, **Then** desaparece de su lista y deja de contar para Populares.
3. **Given** dos libros con el mismo número de favoritos activos, **When** se consulta Populares, **Then** aparecen por orden alfabético de título.
4. **Given** libros con muchas visitas, reservas o reseñas pero pocos favoritos, **When** se consulta Populares, **Then** su posición depende solo de sus favoritos activos.
5. **Given** un lector sin favoritos, **When** abre su lista, **Then** ve un estado vacío que le sugiere explorar el catálogo.
6. **Given** un visitante sin sesión, **When** pulsa "favorito", **Then** se le invita a iniciar sesión o registrarse.

---

### User Story 6 - Publicar reseñas y consultar Mejor calificados (Priority: P2)

Un lector publica reseñas con una calificación de 1 a 5 estrellas y un comentario; puede publicar varias sobre el mismo libro y editar o borrar las suyas. El promedio del libro cuenta solo la reseña más reciente de cada usuario. Cualquier persona consulta Mejor calificados, que solo incluye libros con reseñas de al menos 5 usuarios distintos.

**Why this priority**: Las opiniones de otros lectores ayudan a elegir y forman el ranking Mejor calificados.

**Independent Test**: Un lector publica dos reseñas del mismo libro (2 y 5 estrellas); el promedio usa solo la de 5 y cuenta 1 usuario; con reseñas de 5 usuarios distintos, el libro aparece en Mejor calificados con su promedio y el número de usuarios.

**Acceptance Scenarios**:

1. **Given** un lector con sesión, **When** publica una reseña con 4 estrellas y un comentario, **Then** aparece en la ficha del libro con su nombre visible y su fecha, y el promedio y el número de usuarios se actualizan.
2. **Given** un lector que ya reseñó un libro con 2 estrellas, **When** publica otra con 5, **Then** el promedio cuenta solo la de 5, el número de usuarios no cambia y la reseña anterior sigue visible como historial.
3. **Given** la reseña vigente de un lector, **When** la edita y cambia la calificación, **Then** el promedio se recalcula; si edita una reseña anterior, el promedio no cambia.
4. **Given** la reseña vigente de un lector, **When** la borra, **Then** desaparece y el promedio pasa a contar la reseña válida anterior de ese lector, si la hay.
5. **Given** un lector, **When** intenta editar o borrar la reseña de otra persona, **Then** el sistema lo impide.
6. **Given** un libro con reseñas válidas de 4 usuarios distintos, **When** se consulta Mejor calificados, **Then** el libro no aparece; con 5 usuarios, aparece con su promedio y el número de usuarios.
7. **Given** que ningún libro llega al mínimo de 5 usuarios, **When** se consulta Mejor calificados, **Then** aparece un estado vacío que lo explica.

---

### User Story 7 - Reportar reseñas y moderarlas (Priority: P2)

Un lector reporta una reseña eligiendo un motivo predefinido u "Otro" con una descripción. El administrador consulta los reportes, revisa la reseña, la oculta temporalmente, la vuelve a mostrar, la elimina de forma permanente o descarta el reporte, y su decisión queda registrada.

**Why this priority**: Mantiene la calidad y la seguridad del contenido publicado.

**Independent Test**: Un lector reporta una reseña por spam; el administrador la oculta y la reseña deja de verse y de contar para el promedio; después la elimina de forma permanente y la decisión aparece en el registro de acciones.

**Acceptance Scenarios**:

1. **Given** un lector con sesión, **When** reporta una reseña ajena eligiendo "Spam o publicidad", **Then** el reporte queda pendiente de revisión.
2. **Given** el formulario de reporte, **When** el lector elige "Otro" sin describir el motivo, **Then** el sistema le pide la descripción.
3. **Given** una reseña reportada, **When** el administrador la oculta, **Then** deja de mostrarse y de contar para el promedio y los rankings mientras siga oculta.
4. **Given** una reseña oculta, **When** el administrador la vuelve a mostrar, **Then** vuelve a mostrarse y a contar.
5. **Given** una reseña reportada, **When** el administrador la elimina de forma permanente, **Then** desaparece por completo, los cálculos se actualizan y el registro de acciones guarda la decisión, el actor, la fecha y la referencia, sin el texto de la reseña.
6. **Given** un reporte infundado, **When** el administrador lo descarta, **Then** la reseña sigue visible y el reporte queda cerrado con la decisión registrada.

---

### User Story 8 - Supervisar la plataforma desde el panel de administración (Priority: P2)

El administrador revisa las solicitudes de librerías, activa o suspende librerías, asigna o retira las tiendas sin propietario, supervisa el catálogo, consulta las secciones Reseñas y Populares con información detallada y revisa el registro de acciones administrativas.

**Why this priority**: Es necesario para operar la plataforma con seguridad, pero depende de que existan las librerías, las reservas y las reseñas.

**Independent Test**: El administrador suspende una librería con una reserva pendiente y otra aceptada; la pendiente se rechaza, la aceptada sigue vigente, la librería ya no puede modificar su inventario, y el registro de acciones muestra la suspensión.

**Acceptance Scenarios**:

1. **Given** varias solicitudes, **When** el administrador abre el panel, **Then** ve las pendientes con sus datos y puede aprobarlas o rechazarlas con motivo.
2. **Given** una librería activa con una reserva pendiente y otra aceptada, **When** el administrador la suspende, **Then** la pendiente pasa a "rechazada", la aceptada sigue vigente, los lectores afectados reciben una notificación y la librería no puede modificar su inventario ni aceptar reservas, aunque sí confirmar recogidas.
3. **Given** una librería suspendida, **When** el administrador la reactiva, **Then** recupera la gestión de su inventario y sus reservas, y su historial está intacto.
4. **Given** la sección Reseñas, **When** el administrador la abre, **Then** ve por libro el promedio, los usuarios contados, el total de reseñas y los comentarios.
5. **Given** la sección Populares del panel, **When** el administrador la abre, **Then** ve los libros con su número de favoritos activos.
6. **Given** acciones previas (aprobaciones, rechazos, suspensiones, decisiones de moderación y cambios del catálogo), **When** el administrador consulta el registro, **Then** ve cada acción con el actor, la fecha y hora y el objeto afectado, de la más reciente a la más antigua, sin contraseñas, tokens ni secretos.
7. **Given** un lector o una librería, **When** intenta acceder a cualquier función del panel, **Then** el sistema lo impide.

---

### Edge Cases

- Una librería suspendida intenta modificar precios, stock o aceptar reservas mediante peticiones manipuladas: el sistema lo impide.
- Una librería intenta bajar el stock por debajo de las unidades retenidas por reservas aceptadas: el sistema lo impide e indica cuántas hay retenidas.
- Una reserva vence mientras la librería intenta confirmar su recogida: solo una de las dos operaciones tiene efecto y la unidad se libera o se descuenta una sola vez.
- El lector cancela a la vez que la librería acepta: el resultado es un único estado final coherente y la unidad no queda retenida si la reserva terminó cancelada.
- Se elimina del catálogo un libro con reservas activas, favoritos o reseñas: la baja requiere confirmación con el impacto; las reservas activas se cancelan con motivo y aviso al lector; los favoritos y las reseñas del libro se retiran.
- Un lector intenta reseñar o reportar con texto vacío o desmesurado: el sistema lo rechaza con un mensaje claro.
- Un lector reporta su propia reseña o la misma reseña dos veces: el sistema lo impide.
- Un lector con una solicitud de librería pendiente intenta enviar otra: el sistema lo impide.
- Se cambia el precio de una librería después de reservar: la reserva conserva el precio del momento de la solicitud.
- La URL de un libro, librería o reserva no existe o no pertenece al usuario: se muestra una página de "no encontrado" o "sin permiso" amigable.
- La sesión caduca o deja de ser válida tras un cambio de contraseña: se pide volver a iniciar sesión sin guardar datos parciales.
- Búsquedas con caracteres especiales o texto muy largo: se tratan como texto literal.

## Requirements *(mandatory)*

### Functional Requirements

**Cuentas, roles y acceso**

- **FR-001**: El sistema MUST permitir el registro público de lectores con nombre, correo único (sin distinguir mayúsculas y minúsculas) y contraseña de al menos 8 caracteres con letras y números. Toda cuenta nueva MUST crearse como lector, sin tener en cuenta ningún rol indicado en la solicitud.
- **FR-002**: El sistema MUST distinguir los roles visitante (sin sesión), lector, librería y administrador, y MUST verificar el rol y la propiedad de los datos en cada operación, sin depender de lo que muestre u oculte la interfaz.
- **FR-003**: MUST NOT existir ningún medio público para obtener el rol de administrador. El administrador inicial se crea durante la instalación.
- **FR-004**: Los mensajes de error de inicio de sesión MUST NOT revelar si un correo está registrado. Tras 5 intentos fallidos seguidos, la cuenta MUST quedar bloqueada 15 minutos.
- **FR-005**: Las sesiones MUST caducar a las 24 horas. Una cuenta desactivada MUST perder el acceso en su siguiente acción. V2 no ofrece una función para desactivar cuentas; la regla de V1 se conserva para las cuentas desactivadas fuera de la aplicación.
- **FR-006**: El lector MUST poder cambiar su nombre visible y su contraseña. El cambio de contraseña MUST exigir la contraseña actual y MUST invalidar las demás sesiones de la cuenta.
- **FR-007**: El sistema MUST NOT almacenar ni mostrar contraseñas en forma legible.
- **FR-008**: La navegación MUST adaptarse al rol. El lector MUST ver Inicio, Categorías, Mejor calificados, Populares, Favoritos, Reservas y Perfil. La librería MUST ver además su panel, y el administrador, el panel de administración. Las opciones de un rol MUST NOT aparecer como accesibles a otro.

**Página principal, catálogo y ficha**

- **FR-009**: La página principal MUST incluir la barra de búsqueda, un selector de categorías (menú o lista desplegable) y las secciones Mejor calificados, Populares y Novedades (libros añadidos más recientemente).
- **FR-010**: El catálogo MUST poder consultarse sin sesión, paginado, con búsqueda parcial por título o autor sin distinguir mayúsculas, minúsculas ni tildes, y con filtros combinables de categoría, autor, disponibilidad y rango de precios.
- **FR-011**: Los libros sin existencias MUST seguir apareciendo en el catálogo con un aviso claro de no disponibilidad, salvo que se filtre por disponibilidad.
- **FR-012**: La ficha de un libro MUST mostrar la portada (o una genérica si no tiene), la descripción, los autores, la categoría, el ISBN si existe, el promedio de calificación, el número de usuarios distintos que cuentan para él, las reseñas con su historial y, por cada librería activa que lo ofrece, su precio, sus unidades disponibles y la opción de reservar si hay existencias. Si ninguna librería tiene ejemplares, MUST informar de que actualmente no hay existencias.
- **FR-013**: Las pantallas sin contenido (resultados, favoritos, reseñas, reservas, notificaciones, rankings) MUST mostrar un estado vacío comprensible con una acción sugerida.
- **FR-014**: La interfaz MUST funcionar en teléfonos, tabletas y ordenadores de escritorio.

**Catálogo global y duplicados**

- **FR-015**: El ISBN MUST ser opcional. Si se indica, MUST ser un ISBN-10 o ISBN-13 válido y único en el catálogo.
- **FR-016**: Antes de crear un libro, el sistema MUST buscar duplicados: por ISBN si se indica y, si no, por coincidencias de título y autor sin distinguir mayúsculas, minúsculas ni tildes. Ante una coincidencia exacta de ISBN MUST impedir el alta y ofrecer el libro existente. Ante coincidencias dudosas MUST presentarlas para que la persona elija una o confirme que es un libro distinto. MUST NOT fusionar libros automáticamente.
- **FR-017**: Las librerías activas MUST poder añadir títulos al catálogo global sin aprobación individual. La ficha global (título, autores, categoría, ISBN, descripción, portada, editorial y año) solo MUST poder modificarla el administrador.
- **FR-018**: El precio de referencia del libro MUST ser opcional y MUST NOT mostrarse como precio de venta.

**Librerías e inventario**

- **FR-019**: Un lector MUST poder solicitar una cuenta de librería indicando el nombre, la dirección, el horario y el teléfono del establecimiento. Solo MUST poder tener una solicitud pendiente a la vez y MUST ver su estado y, si se rechaza, el motivo.
- **FR-020**: El administrador MUST poder aprobar una solicitud, lo que convierte la cuenta en cuenta de librería y crea su establecimiento, o rechazarla indicando obligatoriamente el motivo.
- **FR-021**: Cada librería MUST gestionar exclusivamente su propio inventario: añadir libros del catálogo, fijar el stock (entero ≥ 0), fijar su precio (obligatorio, ≥ 0, con dos decimales como máximo) y editar su ficha local (descripción local, notas de la edición y estado del ejemplar), sin alterar la ficha global ni la de otras librerías.
- **FR-022**: El sistema MUST NOT permitir fijar un stock inferior a las unidades retenidas por reservas aceptadas, ni retirar un libro del inventario mientras tenga reservas activas.
- **FR-023**: Cada librería MUST poder definir su plazo de recogida, entre 1 y 14 días (3 por defecto).
- **FR-024**: Una librería MUST NOT poder consultar ni modificar el inventario, los precios, las reservas ni los datos privados de otra librería.
- **FR-025**: Los establecimientos de V1 sin propietario MUST seguir siendo visibles con su inventario, y el administrador MUST poder asignarlos a una cuenta de librería o retirarlos.

**Reservas**

- **FR-026**: Un lector MUST poder solicitar la reserva de una unidad de un libro en una librería activa que lo tenga en su inventario con al menos una unidad disponible en ese momento. Si no hay unidades disponibles, la solicitud MUST rechazarse; la comprobación no retiene stock. La reserva MUST guardar el precio de la librería en ese momento.
- **FR-027**: Un lector MUST NOT tener más de 5 reservas activas (pendientes o aceptadas) en total, ni más de una activa del mismo libro en la misma librería.
- **FR-028**: Una reserva MUST seguir estas transiciones y ninguna otra:
  - de pendiente a aceptada, a rechazada, a cancelada o a vencida;
  - de aceptada a recogida, a cancelada o a vencida.

  Recogida, rechazada, cancelada y vencida son estados finales.
- **FR-029**: Una reserva pendiente MUST NOT retener existencias. Al aceptarla, el sistema MUST comprobar la disponibilidad y retener una unidad en una sola operación indivisible. Si no hay existencias, la aceptación MUST fallar sin cambiar nada, y nunca MUST haber más unidades retenidas que stock, ni siquiera con aceptaciones simultáneas.
- **FR-030**: Al aceptar, la reserva MUST recibir una fecha límite de recogida según el plazo de la librería. Al confirmar la recogida, el stock MUST reducirse en una unidad. Al cancelar o vencer una reserva aceptada, la unidad MUST liberarse una sola vez.
- **FR-031**: El lector MUST poder cancelar sus reservas pendientes o aceptadas. La librería MUST poder rechazar las pendientes y cancelar las aceptadas, y en este último caso MUST indicar un motivo.
- **FR-032**: Una reserva aceptada no recogida MUST pasar automáticamente a vencida al llegar su fecha límite. Una pendiente sin respuesta MUST pasar a vencida a los 7 días.
- **FR-033**: El lector MUST poder consultar sus reservas con el libro, la librería, la dirección, el precio, el estado, las fechas y el motivo si procede. La librería MUST poder consultar las suyas y filtrarlas por estado.

**Notificaciones**

- **FR-034**: El sistema MUST notificar dentro de la aplicación, al menos:
  - al lector: la aceptación, el rechazo, la cancelación por la librería, el vencimiento y la cancelación por suspensión de la librería o por retirada del libro, además de la aprobación o el rechazo de su solicitud de librería;
  - a la librería: las nuevas solicitudes de reserva, las cancelaciones del lector y los vencimientos.
- **FR-035**: Las notificaciones MUST ser solo internas: MUST NOT enviarse correos, SMS ni mensajes por otros canales. El usuario MUST ver cuántas notificaciones no ha leído y MUST poder marcarlas como leídas.

**Suspensión**

- **FR-036**: El administrador MUST poder suspender y reactivar librerías. Una librería suspendida MUST NOT poder gestionar su inventario, sus precios ni su ficha local, MUST NOT aceptar reservas ni recibir solicitudes nuevas, y MUST NOT aparecer como opción de reserva.
- **FR-037**: Al suspender una librería, sus reservas pendientes MUST pasar a rechazadas con un motivo de suspensión. Las aceptadas MUST seguir vigentes hasta su recogida o vencimiento, y la librería MUST poder confirmar su recogida. Los lectores afectados MUST recibir una notificación.
- **FR-038**: La suspensión MUST NOT eliminar el historial de reservas ni las operaciones anteriores de la librería.

**Favoritos y Populares**

- **FR-039**: Los lectores con sesión MUST poder marcar y desmarcar favoritos (como mucho uno por libro y usuario) y consultar su lista con la disponibilidad actual.
- **FR-040**: Populares MUST ordenar los libros solo por su número de favoritos activos, sin ventana temporal. En caso de empate, MUST ordenar alfabéticamente por título. Las visitas, las reservas, las reseñas y las calificaciones MUST NOT influir.

**Reseñas y Mejor calificados**

- **FR-041**: Solo los lectores con sesión MUST poder publicar reseñas, con una calificación entera de 1 a 5, un comentario (de 1 a 2000 caracteres), su autor, el libro y la fecha de publicación. Un usuario MUST poder publicar varias reseñas del mismo libro.
- **FR-042**: El promedio de un libro MUST calcularse con la reseña válida más reciente (por fecha de publicación) de cada usuario. Las reseñas ocultas o eliminadas MUST NOT contar. Junto al promedio MUST mostrarse el número de usuarios distintos que cuentan para él.
- **FR-043**: Las reseñas anteriores de un usuario MUST seguir visibles como historial mientras sean válidas.
- **FR-044**: El autor MUST poder editar la calificación y el comentario de sus propias reseñas y borrarlas. Una reseña borrada por su autor MUST NOT mostrarse ni contar, y MUST NOT poder restaurarse.
- **FR-045**: Tras cualquier publicación, edición, borrado, ocultación o eliminación, el promedio, el número de usuarios contados y el total de reseñas del libro MUST quedar actualizados y coherentes.
- **FR-046**: Mejor calificados MUST incluir solo los libros con reseñas válidas de al menos 5 usuarios distintos, ordenados por promedio descendente (con empate, por más usuarios contados y después por título). MUST mostrar el promedio y los usuarios contados, y MUST ser una sección independiente de Populares.

**Reportes y moderación**

- **FR-047**: Los lectores con sesión MUST poder reportar reseñas ajenas eligiendo un motivo: insultos o acoso; spam o publicidad; contenido ofensivo o discriminatorio; información posiblemente falsa; no trata sobre el libro o revela el final sin aviso; u Otro, con una descripción obligatoria. Un usuario MUST NOT reportar dos veces la misma reseña ni la suya propia.
- **FR-048**: El administrador MUST poder consultar los reportes con su reseña y su motivo, y decidir: ocultar temporalmente la reseña, volver a mostrar una reseña oculta, eliminarla de forma permanente o descartar el reporte.
- **FR-049**: Una reseña oculta MUST NOT mostrarse públicamente ni contar para los cálculos mientras siga oculta. Una reseña eliminada de forma permanente MUST desaparecer por completo y MUST NOT poder restaurarse.
- **FR-050**: Cada decisión de moderación MUST quedar registrada con la acción, el administrador, la fecha y hora y la reseña afectada. El registro de una eliminación permanente MUST NOT conservar el texto de la reseña.

**Panel de administración y registro de acciones**

- **FR-051**: El panel de administración MUST permitir:
  - revisar las solicitudes de librerías;
  - activar o suspender librerías y asignar o retirar los establecimientos sin propietario;
  - consultar y supervisar el catálogo (editar fichas globales y retirar libros con confirmación del impacto);
  - consultar los reportes y moderar;
  - consultar la sección Reseñas, que por libro muestra el promedio, los usuarios contados, el total de reseñas y los comentarios;
  - consultar la sección Populares con el número de favoritos;
  - consultar el registro de acciones.
- **FR-052**: El sistema MUST registrar las acciones relevantes: aprobaciones y rechazos de solicitudes; suspensiones y reactivaciones; decisiones de moderación; cambios en el catálogo global y en los inventarios; transiciones de reserva hechas por librerías o por el sistema; y cambios de contraseña. Cada entrada MUST tener la acción, el actor (o "sistema"), la fecha y hora y el objeto afectado.
- **FR-053**: El registro MUST NOT contener contraseñas, tokens ni secretos, y sus entradas MUST NOT poder modificarse ni eliminarse desde la aplicación. El administrador MUST poder consultarlo de la entrada más reciente a la más antigua y filtrarlo por tipo de objeto.

### Key Entities *(include if feature involves data)*

- **Usuario**: persona con cuenta. Nombre visible, correo único, contraseña protegida, rol (lector, librería o administrador), estado (activa o desactivada), control de intentos fallidos y versión de sesión, que cambia con la contraseña.
- **Solicitud de librería**: petición de un lector para tener una cuenta de librería. Datos propuestos del establecimiento, estado (pendiente, aprobada o rechazada), motivo de rechazo, administrador que decide y fechas.
- **Librería (establecimiento)**: tienda física. Nombre, dirección, horario, teléfono, propietario (cuenta de librería, o ninguno para las tiendas de V1), estado (activa o suspendida) y plazo de recogida.
- **Libro (ficha global)**: título, autores, categoría, ISBN opcional y único, descripción, portada opcional, editorial, año y precio de referencia opcional. Incluye resúmenes de disponibilidad, precio mínimo, favoritos activos, promedio, usuarios contados y total de reseñas.
- **Autor, editorial y categoría**: igual que en V1. La «categoría» es el género de V1 con otro nombre en la interfaz.
- **Oferta de librería (inventario)**: relación entre una librería y un libro. Stock, unidades retenidas, precio de la librería y ficha local (descripción local, notas de la edición y estado del ejemplar).
- **Reserva**: lector, libro, librería, precio en el momento de solicitarla, estado (pendiente, aceptada, rechazada, cancelada, recogida o vencida), motivo (cancelación o rechazo), quién la cerró y las fechas de solicitud, aceptación, límite de recogida y cierre. Conserva copias del título y del nombre y la dirección de la librería.
- **Notificación**: destinatario, tipo, texto breve, referencia al objeto, estado de lectura y fecha.
- **Favorito**: marca de un lector sobre un libro (como mucho una por libro).
- **Reseña**: autor, libro, calificación, comentario, fecha de publicación, fecha de edición y estado (visible, oculta o borrada por su autor).
- **Reporte de reseña**: reseña, lector que reporta, motivo, descripción (obligatoria si el motivo es «Otro»), estado (pendiente o resuelto) y decisión.
- **Entrada del registro de acciones**: acción, actor o sistema, tipo y referencia del objeto, una etiqueta legible, la fecha y hora y, si procede, los datos anteriores y posteriores sin secretos. Es inmutable.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un visitante encuentra un libro concreto y ve en qué librerías está y a qué precio en menos de 30 segundos desde que entra en la página principal.
- **SC-002**: El 95 % de las búsquedas y los filtros muestran resultados en menos de 1 segundo percibido, con un catálogo de 10 000 libros y 500 librerías.
- **SC-003**: Una persona completa su registro como lector en menos de 1 minuto, y un lector solicita una reserva desde la ficha en menos de 1 minuto.
- **SC-004**: El 0 % de los intentos de un lector o de una librería de acceder a funciones o datos que no le corresponden tiene éxito, incluidos los intentos con peticiones manipuladas.
- **SC-005**: En ningún momento hay más unidades retenidas que stock en ninguna librería, incluso con 20 aceptaciones simultáneas sobre la última unidad (0 sobreventas).
- **SC-006**: El 100 % de las reservas que superan su plazo pasan a vencidas y liberan su unidad, si la tenían, sin intervención manual y en menos de 5 minutos.
- **SC-007**: Después de cualquier operación sobre reseñas o favoritos, el promedio, los usuarios contados, el total de reseñas y el número de favoritos que se muestran coinciden al 100 % con el recálculo a partir de los datos.
- **SC-008**: El 100 % de las acciones administrativas y de moderación tienen su entrada en el registro, y ninguna contiene contraseñas, tokens ni secretos.
- **SC-009**: Una librería aprobada da de alta un libro con stock y precio en menos de 2 minutos.
- **SC-010**: Todas las pantallas son utilizables, sin desplazamiento horizontal de la página, a 360 px de ancho, en tableta y en escritorio.

## Assumptions

- Bookia sigue siendo una aplicación web para navegador de escritorio y móvil, en español y con precios en pesos mexicanos (MXN).
- **Fuera de alcance**:
  - Pagos, carrito y envíos; la reserva se paga y recoge en la librería.
  - Aplicación móvil nativa.
  - Notificaciones por correo, SMS o *push*.
  - Recuperación de contraseña por correo y verificación de correo.
  - Inicio de sesión con redes sociales.
  - Subida de archivos de portada.
  - Nombrar administradores desde la aplicación.
  - Restaurar reseñas eliminadas.
- Se conservan las reglas de V1 que no contradicen V2: búsqueda sin tildes, paginación de 20 elementos, autores y editoriales como entidades propias, 20 categorías predefinidas, registro de acciones inmutable y bajas con confirmación del impacto.
- La gestión de inventarios pasa del administrador a cada librería. El administrador puede seguir editando fichas globales y retirar libros o establecimientos para supervisar el catálogo.
- Los datos existentes de V1 (libros, autores, editoriales, categorías, 4 establecimientos de demostración y su inventario) se conservan y se adaptan. Las ofertas sin precio propio toman el precio de referencia del libro como precio de la librería.
- Las notificaciones se consultan dentro de la aplicación y se actualizan al navegar o cada poco tiempo; no hace falta que lleguen en tiempo real.
- Una reseña puede publicarse sin haber reservado el libro.
- V2 no incluye la gestión de usuarios de V1 (cambiar roles o desactivar cuentas desde la aplicación). El estado «desactivada» solo puede asignarse directamente en la base de datos.
- El registro de acciones de V1 se amplía con los nuevos tipos de acción y de objeto.
- La aplicación solo trata los datos personales mínimos (nombre visible y correo, y los datos públicos del establecimiento) conforme a la normativa de privacidad aplicable.
