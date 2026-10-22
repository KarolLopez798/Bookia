# Quickstart: validación de Bookia V2

**Feature**: `002-bookia-v2` | [plan.md](./plan.md) · [data-model.md](./data-model.md) · [contratos](./contracts/)

## 1. Requisitos

Los de V1 ([README](../../README.md)): Node 24, npm 11 y un *replica set* de MongoDB.

## 2. Entorno aislado (decisión D8)

Las pruebas automáticas no necesitan ninguna base de datos: usan `MongoMemoryReplSet`. Para la validación manual **no se usa la base de V1**.

1. Usa una base distinta en el mismo clúster, por ejemplo `bookia_v2_dev`. El usuario de Atlas necesita `readWrite` sobre ella.
2. Define la URI **solo en la terminal**. dotenv no sobrescribe una variable que ya existe, así que `backend/.env` no se toca:

   ```powershell
   $env:MONGODB_URI = 'mongodb+srv://<usuario>:<contraseña>@<cluster>/bookia_v2_dev?retryWrites=true&w=majority'
   npm run db:check
   npm run seed          # índices, categorías y administrador inicial
   npm run seed:demo     # catálogo de demostración (incluye lectores, librerías y reseñas ficticios a partir de M3)
   ```

3. Para probar la migración, copia primero los datos de V1 a la base aislada con `mongodump` y `mongorestore`, y ejecuta `node backend/src/scripts/migrateV2.js` (simulación) y luego `--apply`. La migración no se ejecuta nunca sobre la base de V1 sin autorización expresa.

## 3. Calidad

```powershell
npm run lint
npm test
```

## 4. Escenarios de validación manual

Con `npm run dev` y tres navegadores o perfiles (lector, librería y administrador), recorre cada escenario a 360 px, 768 px y en escritorio.

| # | Escenario | Resultado esperado | Referencia |
|---|---|---|---|
| 1 | Registrarse, cerrar sesión, entrar, cambiar el nombre y la contraseña; usar la sesión antigua de otro navegador | La sesión antigua pide entrar de nuevo | US1 |
| 2 | Fallar 5 veces la contraseña | Mensaje genérico; bloqueo de 15 minutos | FR-004 |
| 3 | Sin sesión: buscar «cien anos», filtrar por categoría, disponibilidad y precio, y abrir la ficha | Ofertas por librería; libro agotado con aviso | US2 |
| 4 | Enviar una solicitud de librería, rechazarla con motivo, enviar otra y aprobarla | El lector ve el motivo; luego tiene «Mi librería» | US3 |
| 5 | La librería añade un libro con stock 1 y precio; propone un título sin ISBN parecido a uno existente | Aviso de posibles duplicados | US3, FR-016 |
| 6 | Dos lectores solicitan el mismo libro (1 unidad); la librería acepta las dos | Se acepta una y la otra da «no hay existencias»; las notificaciones llegan | US4 |
| 7 | Confirmar la recogida; esperar el vencimiento de otra aceptada (con plazo de 1 día y la fecha ajustada en la base aislada) | El stock baja; la vencida libera su unidad | FR-030, FR-032 |
| 8 | El administrador suspende la librería con una pendiente y una aceptada | La pendiente queda rechazada; la aceptada se puede recoger; el inventario queda bloqueado | FR-036 a FR-038 |
| 9 | Cinco lectores marcan favoritos y reseñan; uno publica dos reseñas | Populares con empate alfabético; promedio con la última reseña de cada usuario; aparece en Mejor calificados con 5 usuarios | US5, US6 |
| 10 | Reportar una reseña; ocultarla, volver a mostrarla y eliminarla | Los promedios se actualizan; el registro guarda la decisión sin el texto | US7 |
| 11 | Revisar los paneles Reseñas, Populares y el registro de acciones | Datos coherentes con los escenarios anteriores | US8 |
| 12 | Con una cuenta de librería, pedir a mano `PATCH /api/myStore/books/<libro de otra tienda>` y `/api/stores` | `404` o `403` | SC-004 |

Las diferencias encontradas se anotan en `checklists/validation.md`, que se crea en M7.
