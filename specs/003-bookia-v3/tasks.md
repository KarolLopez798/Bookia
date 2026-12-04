---

description: "Lista de tareas de la feature 003-bookia-v3"
---

# Tasks: Bookia V3: cuentas, avisos externos, portadas, mapas, restauración y seguridad

**Input**: documentos de diseño de `specs/003-bookia-v3/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/rest-api.md](./contracts/rest-api.md), [contracts/ui-routes.md](./contracts/ui-routes.md) y [quickstart.md](./quickstart.md), aprobados por el usuario el 2026-12-02.

**Tests**: son obligatorios por el principio VI de la constitución. En cada módulo las pruebas se escriben primero y deben fallar antes de implementar.

**Organization**: las fases siguen los módulos N1 a N10 del plan, en el orden que fijó el usuario. N4 (historia 4) está retirado y su número no se reutiliza.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: se puede hacer en paralelo (archivos distintos y sin dependencias pendientes).
- **[Story]**: US1 a US10 de spec.md, sin US4.

## Convenciones para todas las tareas

Son las de [V2](../002-bookia-v2/tasks.md#convenciones-para-todas-las-tareas) (rutas relativas a `bookia/`, 300 líneas como máximo, `HttpError`, `runInTransaction` con la auditoría dentro y solo Tailwind), más estas:

- **Dependencias**: ninguna nueva en `package.json` (research.md § Restricción de partida).
- **Rutas nuevas**: cada una se añade a la tabla de `backend/tests/integration/authorization.test.js`.
- **Servicios externos**: las pruebas nunca salen a la red; usan dobles de `fetch` y el transporte de correo `memory`.
- **Interfaz**: sistema de diseño de D0 a D6 (`btn`, `field`, superficies de 6 px) y tarjetas en lugar de tablas por debajo de 1024 px (H9).
- **Protocolo de trabajo**: cada módulo termina con lint, pruebas, build y revisión en el navegador, y se presenta al usuario antes de seguir. Ninguna escritura en Atlas sin su autorización en el momento.

---

## Phase 1: Setup

V3 no necesita preparación: usa el monorepo, las dependencias y el CI de V2. Las variables de entorno se añaden en el módulo que las usa.

---

## Phase 2: Foundational

No hay tareas que bloqueen a todos los módulos. Las dependencias entre módulos están en § Dependencies.

---

## Phase 3: N1. Gestión de usuarios (US1, Priority: P1) 🎯

**Goal**: FR-001 a FR-005.

**Independent Test**: la historia 1 de spec.md.

### Pruebas

- [x] T001 [P] [US1] Escribe `backend/tests/integration/adminUsers.test.js`: listado con filtros, búsqueda sin tildes ni mayúsculas y sin campos sensibles; impacto; desactivar a un lector (sesión cerrada, reservas canceladas con `account_deactivated`, unidad liberada, solicitud rechazada, aviso a la librería, auditoría); desactivar una cuenta de librería (librería suspendida); reactivar; `409` de `CANNOT_DISABLE_SELF`, `ALREADY_DISABLED` y `ALREADY_ACTIVE`; y la carrera de dos administradores que se desactivan a la vez (siempre queda uno).
- [x] T002 [P] [US1] Escribe `backend/tests/unit/controllers/adminUsersController.test.js` con los modelos y el servicio simulados, y amplía `backend/tests/unit/services/reservationTransitions.test.js` con `account_deactivated`.
- [x] T003 [P] [US1] Escribe `frontend/tests/pages/admin/AdminUsersPage.test.jsx`: lista, búsqueda y filtros en la URL, diálogo con el impacto, reactivar, sin acción sobre la propia cuenta, error de la API y tarjetas en el móvil.

### Implementación

- [x] T004 [US1] En `backend/src/models/User.js`: campo interno `admin_lock` (Number, `default: 0`; oculto en `toJSON` y en la auditoría) e índice `{created_at: -1, _id: -1}`. En `backend/src/models/Reservation.js`: motivo `account_deactivated` en `CLOSE_REASONS`.
- [x] T005 [US1] En `backend/src/services/reservationTransitions.js`: acción `account_deactivated` (de `pending` o `accepted` a `cancelled`) que avisa solo a la librería.
- [x] T006 [US1] Crea `backend/src/services/userAdminService.js`: `deactivationImpact`, `deactivateUser` y `reactivateUser` (V3-R1), con `assertOtherActiveAdmin`.
- [x] T007 [US1] Crea `backend/src/validators/userValidators.js`, `backend/src/controllers/adminUsersController.js` y `backend/src/routes/adminUsersRoutes.js` (montado en `/api/admin/users`), y `accentInsensitiveRegExp` en `backend/src/utils/escapeRegExp.js`.
- [x] T008 [US1] En `backend/src/services/storeLifecycleService.js`: no se puede activar una librería cuya cuenta propietaria está desactivada (`409 OWNER_DISABLED`).
- [x] T009 [P] [US1] Crea `frontend/src/services/usersService.js` y `frontend/src/components/UserStatusDialog.jsx` (impacto al desactivar, motivo opcional de 300 caracteres como máximo, y reactivar).
- [x] T010 [US1] Crea `frontend/src/pages/admin/AdminUsersPage.jsx` (tabla desde 1024 px y tarjetas por debajo), la ruta `/admin/users` en `frontend/src/routes.jsx`, el acceso en `AdminDashboardPage.jsx` y la etiqueta de `account_deactivated` en `frontend/src/utils/reservationStatusLabel.js`.

**Checkpoint**: lint, pruebas y build en verde; quickstart.md, escenarios 1 y 2 (desactivación).

---

## Phase 4: N2. Avisos por correo y push (US2, Priority: P1)

**Goal**: FR-006 a FR-009. Ver V3-R2, V3-R3 y V3-R4.

**Independent Test**: la historia 2 de spec.md.

### Pruebas

- [x] T011 [P] [US2] Escribe `backend/tests/unit/services/mailService.test.js`: transportes `memory`, `console` y `brevo` (con `fetch` simulado, su cabecera `api-key` y un error distinto de 2xx); las plantillas escapan el HTML y llevan texto plano y enlace.
- [x] T012 [P] [US2] Escribe `backend/tests/unit/services/vapid.test.js`: el JWT ES256 se verifica con la clave pública, `aud` es el origen del `endpoint` y caduca en 12 horas como máximo.
- [x] T013 [P] [US2] Escribe `backend/tests/integration/outbound.test.js`: un aviso crea un envío por canal activo en la misma transacción; un fallo no deshace la reserva; reintentos a 1, 5, 15 y 60 minutos y `failed` al quinto; `404` y `410` borran la suscripción; dos trabajadores no envían el mismo mensaje.
- [x] T014 [P] [US2] Escribe `backend/tests/integration/notificationSettings.test.js`: ajustes, alta y baja de suscripciones propias, `endpoint` de un dominio no admitido y filtro `unread`.
- [x] T015 [P] [US2] Escribe `frontend/tests/components/NotificationSettings.test.jsx` y `frontend/tests/hooks/usePushSubscription.test.jsx`: permiso concedido, denegado y navegador sin soporte.

### Implementación

- [x] T016 [US2] En `backend/src/config/env.js` y `backend/.env.example`: `MAIL_TRANSPORT` (`brevo`, `console` o `memory`; `console` por defecto), `BREVO_API_KEY` (obligatoria con `brevo`), `MAIL_FROM`, `APP_BASE_URL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` y `OUTBOUND_INTERVAL_MS` (30000). Sin claves VAPID, push queda desactivado.
- [x] T017 [P] [US2] Crea los modelos `backend/src/models/PushSubscription.js` y `backend/src/models/OutboundMessage.js`, y añade `notify_email` (`default: true`) a `User.js` (data-model.md).
- [x] T018 [P] [US2] Crea `backend/src/services/mail/`: `mailService.js`, `brevoTransport.js` y `templates.js`.
- [x] T019 [P] [US2] Crea `backend/src/services/push/`: `vapid.js` y `pushSender.js` (cuerpo vacío, `TTL` y lista de dominios de servicios push, para no hacer peticiones a direcciones arbitrarias), y `backend/src/scripts/vapidKeys.js` (`npm run vapid:keys`).
- [x] T020 [US2] Crea `backend/src/services/outboundService.js` y llámalo desde `notificationService.notify`, dentro de la misma transacción.
- [x] T021 [US2] Crea `backend/src/jobs/sendOutboundMessages.js` (reserva atómica de cada mensaje, 5 intentos como máximo) y arráncalo y párelo en `backend/src/server.js`.
- [x] T022 [US2] Crea `backend/src/controllers/notificationSettingsController.js` y sus rutas en `profileRoutes.js`; añade el filtro `unread` a `GET /notifications`.
- [x] T023 [US2] Crea `frontend/public/sw.js`, `frontend/src/hooks/usePushSubscription.js`, `frontend/src/hooks/useNotificationSettings.js` y `frontend/src/components/NotificationSettings.jsx`, y añádelo a `ProfilePage.jsx`. Cerrar sesión quita la suscripción de ese navegador.

**Checkpoint**: quickstart.md, escenario 4, con Chrome real para push.

---

## Phase 5: N3. Recuperación de contraseña y verificación del correo (US3, Priority: P1)

**Goal**: FR-010 a FR-014. Ver V3-R5.

**Independent Test**: la historia 3 de spec.md.

### Pruebas

- [x] T024 [P] [US3] Escribe `backend/tests/integration/passwordReset.test.js`: misma respuesta con correo existente, inexistente y desactivado; token guardado solo como hash; un solo uso; caduca a la hora; uno nuevo anula el anterior; cierra sesiones, reinicia el bloqueo y verifica el correo; límite de 3 por hora y correo.
- [x] T025 [P] [US3] Escribe `backend/tests/integration/emailVerification.test.js`: correo al registrarse, enlace de 24 horas, reenvío y bloqueo `403 EMAIL_NOT_VERIFIED` de las cuatro acciones de FR-013.
- [x] T026 [P] [US3] Escribe `backend/tests/integration/migrateV3.test.js`: simula por defecto, `--apply` verifica solo las cuentas existentes y repetirla no cambia nada.
- [x] T027 [P] [US3] Escribe las pruebas de `ForgotPasswordPage`, `ResetPasswordPage`, `VerifyEmailPage` y `EmailVerificationNotice` en `frontend/tests/`.

### Implementación

- [x] T028 [US3] Crea `backend/src/models/AccountToken.js` y `backend/src/services/accountTokenService.js`, y añade `email_verified_at` a `User.js`, a `UserMe` y al listado de usuarios.
- [x] T029 [US3] Crea `passwordResetController.js` y `emailVerificationController.js` en `backend/src/controllers/`, sus rutas en `authRoutes.js` y `profileRoutes.js`, y los límites por IP y por correo.
- [x] T030 [US3] Crea `backend/src/middlewares/requireVerifiedEmail.js` y aplícalo a crear reserva, publicar reseña, reportar y solicitar librería.
- [x] T031 [US3] Crea `backend/src/scripts/migrateV3.js` (`npm run migrate:v3`): simula por defecto y `-- --apply` escribe. Actualiza los datos de demostración y las fábricas de pruebas para crear cuentas verificadas.
- [x] T032 [US3] Crea las páginas `/forgotPassword`, `/resetPassword/:token` y `/verifyEmail/:token`, y el enlace en `LoginPage.jsx`.
- [x] T033 [US3] Crea `frontend/src/components/EmailVerificationNotice.jsx` y úsalo en `Layout.jsx`, `ProfilePage.jsx` y las cuatro acciones bloqueadas.

**Checkpoint**: quickstart.md, escenarios 5 y 6. Después, con autorización, `migrate:v3` en Atlas.

---

## Phase 6: N5. Portadas subidas (US5, Priority: P2)

**Goal**: FR-019 a FR-022. Ver V3-R7.

**Independent Test**: la historia 5 de spec.md.

### Pruebas

- [x] T034 [P] [US5] Escribe `backend/tests/unit/utils/imageSignature.test.js`: JPEG, PNG y WebP reales con metadatos (se quitan y la imagen sigue siendo válida), PDF con extensión falsa, archivo truncado y dimensiones fuera de 100 a 4000 px.
- [x] T035 [P] [US5] Escribe `backend/tests/integration/covers.test.js`: subir, sustituir y quitar (el archivo anterior desaparece), borrar el libro, propuesta de una librería, `413`, `415` y `422`, y purga de huérfanas a las 24 horas.
- [x] T036 [P] [US5] Escribe `frontend/tests/components/CoverInput.test.jsx` y `frontend/tests/utils/resizeImage.test.js`.

### Implementación

- [x] T037 [US5] Crea `backend/src/utils/imageSignature.js` y `backend/src/services/coverStorage.js` (GridFS, bucket `covers`).
- [x] T038 [US5] Añade `cover_file_id` a `Book.js` y la `cover_url` calculada a los serializadores; los dos campos son excluyentes. Incluye el borrado en `cascadeService.js`.
- [x] T039 [US5] Crea `coversController.js` y `coversRoutes.js`, y acepta `cover_file_id` al crear y editar un libro. _(Una sola ruta de subida, `POST /covers`, para administración y librerías; se descartan `PUT` y `DELETE /admin/books/:id/cover`. Además, `covers:fill` deja de sobrescribir una portada subida.)_
- [x] T040 [US5] Crea `backend/src/jobs/purgeOrphanCovers.js` y arráncalo en `server.js`.
- [x] T041 [US5] Crea `frontend/src/utils/resizeImage.js` (600 × 900 px como máximo), `frontend/src/services/coversService.js` y `frontend/src/components/CoverInput.jsx`, y úsalo en `BookForm.jsx`.

**Checkpoint**: quickstart.md, escenario 7.

---

## Phase 7: N6. Nombrar y retirar administradores (US6, Priority: P2)

**Goal**: FR-023 a FR-025.

**Independent Test**: la historia 6 de spec.md.

- [x] T042 [P] [US6] Amplía `backend/tests/integration/adminUsers.test.js` (o un archivo nuevo si pasa de 300 líneas): nombrar a un lector verificado, `NOT_A_READER`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_DISABLED`, retirar, `LAST_ADMIN` y la carrera de los dos últimos.
- [x] T043 [P] [US6] Amplía `frontend/tests/pages/admin/AdminUsersPage.test.jsx` con las dos acciones.
- [x] T044 [US6] Añade `grantAdmin` y `revokeAdmin` a `userAdminService.js`, con sus rutas. Al nombrar administrador se cancelan sus reservas activas, porque el rol no puede gestionarlas, y el diálogo lo avisa.
- [x] T045 [US6] Añade las acciones a `AdminUsersPage.jsx`, con confirmación.

**Checkpoint**: quickstart.md, escenarios 2 y 3.

---

## Phase 8: N7. Restaurar reseñas (US7, Priority: P3)

**Goal**: FR-026 a FR-029. Ver V3-R8.

**Independent Test**: la historia 7 de spec.md.

- [x] T046 [P] [US7] Escribe `backend/tests/integration/reviewRestore.test.js`: eliminar deja `removed` con su texto y sin contar; restaurar recalcula; recuperar como autor hasta los 30 días; `RECOVERY_EXPIRED`; nadie recupera la de otro; y la purga vacía el texto.
- [x] T047 [P] [US7] Escribe `frontend/tests/pages/admin/RemovedReviewsPage.test.jsx` y amplía `MyReviewsPage.test.jsx`.
- [x] T048 [US7] Añade a `Review.js` el estado `removed`, `removed_at`, `removed_by` y `deleted_at`; `comment` admite `null` solo en `deleted`.
- [x] T049 [US7] En `moderationService.js` y `reviewsController.js`: la eliminación pasa a `removed`, el borrado del autor conserva el texto 30 días, y se añaden restaurar y recuperar. Revisa la auditoría para que siga sin guardar el texto.
- [x] T050 [US7] Crea `backend/src/jobs/purgeDeletedReviews.js` y las rutas de contracts/rest-api.md § Reseñas.
- [x] T051 [US7] Crea `frontend/src/pages/admin/RemovedReviewsPage.jsx` y añade «Recuperar» a `MyReviewsPage.jsx`.

**Checkpoint**: quickstart.md, escenario 8.

---

## Phase 9: N8. Enlaces a Google Maps (US8, Priority: P3)

**Goal**: FR-030 a FR-032. Ver V3-R9.

**Independent Test**: la historia 8 de spec.md.

- [x] T052 [P] [US8] Escribe `frontend/tests/utils/mapsLinks.test.js` (codificación de `#`, acentos y «s/n», y ciudad añadida solo si falta) y `frontend/tests/components/MapLinks.test.jsx`.
- [x] T053 [US8] Crea `frontend/src/utils/mapsLinks.js` y `frontend/src/components/MapLinks.jsx` (nueva pestaña con `rel="noopener noreferrer"` y la librería en el nombre accesible).
- [x] T054 [US8] Úsalo en `OfferList.jsx`, `ReservationCard.jsx`, `StoreSettingsPage.jsx` y `StoreApplicationPage.jsx`.

**Checkpoint**: quickstart.md, escenario 9.

---

## Phase 10: N9. Limpieza (US9, Priority: P3)

**Goal**: FR-033 y FR-034. Ver V3-R10.

**Independent Test**: la historia 9 de spec.md.

- [x] T055 [P] [US9] Escribe `backend/tests/integration/demoPurge.test.js`: simula por defecto, `--apply` borra solo lo de demostración y lo relacionado, `--keep-stores` conserva las librerías y el catálogo real no cambia. _(2026-12-04: las 4 librerías pasan a tener datos reales, así que se conservan por defecto y `--with-stores` las retira. `npm run stores:rename` pone esos datos en una base ya sembrada.)_
- [x] T056 [US9] Crea `backend/src/scripts/demoPurge.js` (`npm run demo:purge`).
- [x] T057 [US9] Marca en `specs/001-book-catalog-stores/tasks.md` cada tarea resuelta por V2, con su referencia, y las descartadas, con su decisión.
- [x] T058 [US9] **Con autorización del usuario en el momento, también para la copia**: una sola copia de la base real, simulación de `migrate:v3` y de `stores:rename`, y después aplicarlas. No ejecutar `seed:demo` contra Atlas antes de `stores:rename`: crearía cuatro librerías duplicadas. El catálogo y el inventario de ejemplo se quedan (decidido el 2026-12-04), así que `demo:purge` no se aplica salvo que el usuario lo pida.
- [ ] T059 [US9] **Con autorización del usuario**: portadas de los 10 libros reales que no la tienen.

**Checkpoint**: quickstart.md, escenario 10.

---

## Phase 11: N10. Seguridad (US10, Priority: P3)

**Goal**: FR-035 a FR-040. Ver V3-R11, V3-R12 y V3-R13.

**Independent Test**: la historia 10 de spec.md.

### Pruebas

- [x] T060 [P] [US10] Escribe `backend/tests/integration/ownerPolicy.test.js`: por cada colección de data-model.md § Reglas de propiedad, consultas, cambios, borrados y agregaciones **sin filtro** con dos lectores y dos librerías; anónimo sin acceso; un filtro del código no amplía el permiso; y toda colección con dueño tiene regla.
- [x] T061 [P] [US10] Escribe `backend/tests/unit/security/requestContext.test.js`: el contexto no se mezcla entre peticiones simultáneas y los usos de `runAsSystem` coinciden con una lista aprobada.
- [x] T062 [P] [US10] Escribe `backend/tests/integration/origin.test.js`: CORS solo para la lista, escrituras ajenas con `403 ORIGIN_NOT_ALLOWED` y sin efecto, `null`, subdominios parecidos, peticiones sin `Origin`, y el arranque en producción sin `APP_BASE_URL` https falla.
- [x] T063 [P] [US10] Escribe `backend/tests/integration/securityHeaders.test.js`: cada cabecera en la página, en la API y en un error; `no-store` en la API salvo las portadas; y la SPA no responde a rutas de `/api`.

### Implementación

- [x] T064 [US10] Crea `backend/src/security/requestContext.js` y conéctalo a `app.js`, `authenticate.js` y `loadOwnStore.js`.
- [x] T065 [US10] Crea `backend/src/security/ownerPolicy.js` y aplícalo colección a colección, con `runAsSystem` en las operaciones entre dueños. La batería completa de V2 debe seguir en verde tras cada una.
- [x] T066 [US10] Crea `backend/src/middlewares/verifyOrigin.js` y cambia `cors` por la lista cerrada de orígenes en `app.js` y `env.js`.
- [x] T067 [US10] Crea `backend/src/middlewares/securityHeaders.js` y `backend/src/middlewares/serveSpa.js`, añade `npm start` para producción y quita de `vite.config.js` la CSP en `<meta>` si Express la envía ya como cabecera.
- [x] T068 [P] [US10] Regla de ESLint que prohíbe `Model.collection` fuera de `scripts/`, las pruebas y `coverStorage.js`.
- [x] T069 [P] [US10] Escribe en `README.md` la guía de Atlas (usuario de mínimos permisos, usuario de migraciones y lista de IP) y la del despliegue con un solo servicio. El usuario aplica los cambios de su cuenta.

**Checkpoint**: quickstart.md, escenarios 11 a 13, con el build de producción en el navegador.

---

## Phase 12: Cierre

- [x] T070 Recorre los 13 escenarios de quickstart.md y anota el resultado en `specs/003-bookia-v3/checklists/validation.md`, con accesibilidad y 360, 768 y 1280 px.
- [x] T071 [P] Amplía `backend/tests/integration/performance.test.js` con las consultas nuevas (sin recorridos completos).
- [x] T072 [P] Actualiza `README.md`, `CLAUDE.md` y la hoja de costos (un solo servicio de hosting).
- [x] T073 Ejecuta `npm run lint`, `npm test`, `npm run licenses` y `npm run build`, y revisa el plan contra la constitución.

---

## Dependencies & Execution Order

- **N1, N2, N5, N7 y N8** no dependen de otro módulo.
- **N3** necesita N2 (envío de correo). **N6** necesita N1 y N3 (correo verificado). **N9** necesita N5 (portadas subidas).
- **N10** va al final: cubre las colecciones que añaden los demás.
- Dentro de cada módulo: pruebas, modelos, servicios, rutas e interfaz.

**Ejecución**: en el orden del usuario, un módulo cada vez. N1 es el primer incremento utilizable por sí solo.

**En paralelo**: las pruebas marcadas [P] de un mismo módulo, por ejemplo T001, T002 y T003.
