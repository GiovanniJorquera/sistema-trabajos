# Bitácora de implementación

Sistema de trabajos de oficina y terreno.

## 1. Estructura revisada

El proyecto quedó dividido en:

- `backend/`: API Node.js, Express, MySQL y autenticación JWT.
- `web-oficina/`: aplicación Angular para administración.
- `documentacion/`: reglas de negocio y bitácora del proyecto.

## 2. Autenticación inicial

### Backend

Archivo: `backend/src/routes/auth.routes.js`

Se revisó y dejó funcionando el endpoint:

```http
POST /api/auth/login
```

El login:

- Recibe `nombre_usuario` y `password`.
- Busca el usuario en MySQL.
- Comprueba que la cuenta esté activa.
- Compara la contraseña original contra `password_hash` usando `bcrypt.compare`.
- Genera un token JWT con duración configurable.
- Devuelve los datos básicos del usuario.

El JWT ahora incluye:

- `id`
- `rol`
- `cuadrilla_id`
- `trabajador_id`

Importante: el cliente debe enviar la contraseña original. El hash bcrypt debe permanecer únicamente en `usuarios.password_hash`.

## 3. Middleware de seguridad

Archivo: `backend/src/middleware/auth.middleware.js`

Se utilizaron dos middlewares:

- `verificarToken`: comprueba `Authorization: Bearer <token>`.
- `permitirRoles(...roles)`: limita el acceso según el rol.

Respuestas principales:

- `401`: token ausente, inválido o vencido.
- `403`: usuario autenticado sin permisos.

## 4. Rutas protegidas del backend

### Salud

Archivo: `backend/src/routes/health.routes.js`

Se agregó:

```http
GET /api/health/privado
```

La ruta requiere un JWT y devuelve `req.usuario`.

Las rutas públicas existentes se conservaron:

```http
GET /api/health/
GET /api/health/db
```

### Personal

Archivo: `backend/src/routes/personal.routes.js`

Protecciones agregadas:

- `GET /api/cuadrillas`: cualquier usuario autenticado.
- `POST /api/cuadrillas`: autenticación y rol `ADMIN`.
- `GET /api/trabajadores`: cualquier usuario autenticado.
- `POST /api/trabajadores`: autenticación y rol `ADMIN`.

### Importaciones

Archivo: `backend/src/routes/import.routes.js`

La ruta de importación requiere:

- Token válido.
- Rol `ADMIN`.
- Archivo `.xlsx` o `.xls`.

Ruta actual:

```http
POST /api/importaciones/preview
```

Aunque conserva el nombre `preview`, actualmente procesa y guarda los trabajos en la base de datos.

### Trabajos

Archivos:

- `backend/src/controllers/trabajo.controller.js`
- `backend/src/routes/trabajo.routes.js`
- `backend/src/server.js`

Se agregó:

```http
GET /api/trabajos
```

La ruta requiere autenticación y permite consultar las cuatro vistas:

- `PENDIENTES`
- `CORTE`
- `REPOSICION`
- `FALLIDAS`

Filtros disponibles:

```http
/api/trabajos?vista=PENDIENTES&fecha_desde=2026-01-01&fecha_hasta=2026-12-31&cuadrilla=1
```

Reglas de acceso:

- `TRABAJADOR`: solo consulta trabajos de su `trabajador_id`.
- `ADMIN`, `OFICINA` y `CONTADOR`: pueden consultar trabajos globalmente y filtrar por cuadrilla.

Los trabajos sin `trabajador_id` no aparecen en las consultas de usuarios
`TRABAJADOR` hasta que sean asignados individualmente.

Las funciones existentes de trabajos y ganancias se conservaron.

## 5. Importación real de Excel

### Procesamiento

Archivo: `backend/src/services/excel.service.js`

El procesador admite tres tipos de planilla:

- `LECTURA`: reconoce `Cod Lector`, `Nombre Lector`, `Id Servicio` o `Cuenta Contrato`, `Medidor`, `Direccion`, `Localidad`, `Fecha Lectura`, `Hora Lectura`, `Clave Lect.` y `Clave Obs.`. Para coordenadas acepta `Coordenada X/Y`, `Coordenadas X/Y`, `Longitud/Latitud` o `Longitude/Latitude`.
- `CORTE` y `REPOSICION`: detecta encabezados con diferencias de mayúsculas, espacios y tildes. Además de los campos del trabajo, mapea `DIRECCION`/`DIRECCIÓN`, `COMUNA`/`LOCALIDAD` y `MEDIDOR`.

El servicio lee tanto una ruta de archivo como un `Buffer`, lo que conserva compatibilidad con llamadas existentes. Normaliza acciones y estados, convierte fechas y horas, valida los campos requeridos y devuelve un resumen. La clasificación para `CORTE` y `REPOSICION` produce `COMPLETADO`, `FALLIDO`, `PENDIENTE` o `POR_REVISAR`.

Campos obligatorios por tipo:

```text
LECTURA: Id Servicio o Cuenta Contrato
CORTE/REPOSICION: AVISO, ACCION, CUADRILLA
```

### Persistencia

La ruta de importación ahora:

- Crea un registro en `importaciones`.
- Usa Multer con `diskStorage` en `os.tmpdir()` y permite archivos de hasta 100 MB.
- Lee el Excel desde la ruta temporal y lo elimina en `finally`, tanto en éxito como en error.
- Para `LECTURA`, busca o crea el trabajador usando la columna SQL `rut` y el nombre.
- Para `CORTE` y `REPOSICION`, resuelve la cuadrilla por ID o por nombre y crea una cuadrilla si no existe.
- Guarda y actualiza `direccion`, `localidad`, `medidor`, `coordenada_x` y `coordenada_y` en `trabajos`.
- Inserta trabajos nuevos.
- Actualiza trabajos existentes usando `tipo + aviso`.
- Cuenta registros válidos y con error.
- Usa transacciones MySQL.
- Ejecuta `commit` si todo termina correctamente.
- Ejecuta `rollback` si ocurre un error.

La tabla `trabajos` tiene restricciones únicas para evitar duplicados por tipo y aviso.

La lectura desde disco evita mantener además el buffer de Multer, pero `xlsx` y `sheet_to_json` siguen materializando el libro y sus filas en memoria; no equivale a procesamiento por streaming.

## 6. Frontend Angular

### Zone.js

Archivo: `web-oficina/src/main.ts`

Se agregó:

```typescript
import 'zone.js';
```

También se declaró `zone.js` en `web-oficina/package.json`.

### Interceptor JWT

Archivo creado:

`web-oficina/src/app/core/interceptors/auth.interceptor.ts`

El interceptor agrega automáticamente el encabezado:

```http
Authorization: Bearer <token>
```

Archivo actualizado:

`web-oficina/src/app/app.config.ts`

Se registró con `provideHttpClient(withInterceptors([authInterceptor]))`.

### Guard de autenticación

Archivo creado:

`web-oficina/src/app/core/guards/auth.guard.ts`

El guard:

- Comprueba si existe una sesión.
- Permite el acceso si hay token válido cargado.
- Redirige a `/login` si no hay autenticación.

Archivo actualizado:

`web-oficina/src/app/core/services/auth.ts`

Se agregó el método `estaAutenticado()`.

### Servicio de trabajos

Archivo creado:

`web-oficina/src/app/core/services/trabajo.ts`

Consulta:

```http
GET /api/trabajos
```

Permite enviar filtros de:

- Vista.
- Fecha desde.
- Fecha hasta.
- Cuadrilla.

El parámetro enviado al backend para cuadrilla es `cuadrilla`.

### Panel de trabajos

Archivos:

- `web-oficina/src/app/features/trabajos/trabajos/trabajos.ts`
- `web-oficina/src/app/features/trabajos/trabajos/trabajos.html`
- `web-oficina/src/app/features/trabajos/trabajos/trabajos.scss`

Se reemplazó el componente generado por un panel funcional con:

- Pestañas `PENDIENTES`, `CORTE`, `REPOSICION` y `FALLIDAS`.
- Cada pestaña muestra el total de trabajos que coincide con la vista y los filtros vigentes; el backend calcula los cuatro totales sin depender de la página actual.
- Filtros por fecha.
- Filtro por cuadrilla para administradores.
- Tabla responsive.
- Estados de carga, error y lista vacía.
- Cierre de sesión.
- Enlace de importación visible solo para `ADMIN`.

La tabla usa los campos reales del backend:

- `tipo`
- `resultado`
- `cuadrilla_nombre`
- `cuenta_contrato`
- `aviso`
- `accion`
- `estado_plataforma`

### Rutas Angular

Archivo: `web-oficina/src/app/app.routes.ts`

Se registraron rutas protegidas:

```http
/trabajos
/importar
```

Ambas usan `authGuard`.

La ruta comodín redirige a `/login`.

### Login Angular

Archivo: `web-oficina/src/app/features/auth/login/login.ts`

Después de un login exitoso:

```typescript
this.router.navigate(['/trabajos']);
```

Se eliminó el `alert` de prueba.

## 7. Módulo de importación Angular

### Servicio

Archivo creado o reemplazado:

`web-oficina/src/app/core/services/importacion.ts`

Envía un `FormData` con:

- `archivo`
- `tipo`

Tipos permitidos:

- `CORTE`
- `REPOSICION`
- `LECTURA`

### Componente

Archivos:

- `web-oficina/src/app/features/importacion/importacion/importacion.ts`
- `web-oficina/src/app/features/importacion/importacion/importacion.html`
- `web-oficina/src/app/features/importacion/importacion/importacion.scss`

Funciones implementadas:

- Selección de archivos Excel.
- Validación de extensiones `.xlsx` y `.xls`.
- Selección de tipo de trabajo.
- Subida al backend.
- Mensajes de éxito y error.
- Indicador de carga.
- Resumen de importación.
- Navegación a trabajos.
- Cierre de sesión.

Se agregó `finalize()` para garantizar que el estado `cargando` vuelva a `false` tanto si la petición termina correctamente como si falla.

## 8. Problemas corregidos durante el proceso

- Uso del hash bcrypt como si fuera la contraseña.
- Falta de `zone.js` en el arranque de Angular.
- Falta de interceptor JWT.
- Falta de método `estaAutenticado()`.
- Rutas de backend sin protección.
- Ruta Angular `/trabajos` inexistente.
- Ruta Angular `/importar` inexistente.
- Servicio Angular apuntando a `/excel` mientras el backend usaba `/preview`.
- Falta del campo `tipo` en el `FormData`.
- Uso incorrecto de `*for` en una plantilla Angular; se corrigió a `*ngFor`.
- Nombres de campos de la tabla que no coincidían con la API.
- Importación que solo mostraba vista previa y no guardaba datos.
- Estado de carga que podía quedar activo.
- Servidor Node ejecutándose con rutas antiguas; se indicó reiniciarlo desde `backend`.

## 9. Validaciones realizadas

- Diagnósticos sin errores en los archivos modificados.
- Validación de sintaxis Node en las rutas backend.
- Compilación del frontend Angular.
- Consulta del esquema real de MySQL.
- Confirmación de las tablas `trabajos`, `importaciones`, `historial_cambios` y `cuadrillas`.
- Confirmación de la restricción única `tipo + aviso`.

## 10. Control de acceso individual

Archivo actualizado:

`backend/src/controllers/trabajo.controller.js`

Las consultas `obtenerTrabajos` y `obtenerTrabajadoresTrabajos` ahora:

- Filtran a `TRABAJADOR` por `t.trabajador_id`.
- Devuelven `403` si la cuenta no tiene trabajador asociado.
- Permiten acceso global a `ADMIN`, `OFICINA` y `CONTADOR`.
- Permiten a esos roles filtrar por cuadrilla.
- Devuelven `400` para una vista inválida.
- Aceptan `fecha_desde` y `fecha_hasta` de forma independiente.
- Incluyen `trabajador_id` en los resultados.

## 11. Comandos de ejecución

Backend:

```powershell
cd c:\Proyectos\sistema-trabajos\backend
npm.cmd start
npm run dev
```

Frontend:

```powershell
cd c:\Proyectos\sistema-trabajos\web-oficina
npm.cmd start
```

Compilación frontend:

```powershell
npm.cmd run build
ng serve
```

## 12. Pendientes recomendados

- Registrar historial detallado en `historial_cambios` cuando una reimportación modifique campos existentes.
- Mostrar en la interfaz el detalle de filas omitidas y sus errores.
- Crear pruebas automatizadas para login, guard, filtros e importación.
- Cambiar el nombre `/preview` a `/importar` en una futura migración si se desea que la URL refleje la persistencia real.

## 13. Cambios recientes de importación (19-oct-2026)

### Carga y procesamiento

En `backend/src/routes/import.routes.js`, Multer usa `diskStorage` en `os.tmpdir()` con límite de 100 MB. El archivo se procesa desde su ruta y se elimina en `finally`, incluso ante errores. `backend/src/services/excel.service.js` acepta rutas y `Buffer`; el uso de disco evita mantener el buffer de Multer, pero `xlsx` y `sheet_to_json` todavía cargan el libro y sus filas en memoria.

En `backend/src/server.js`, CORS permite cualquier origen (`*`), los métodos `GET`, `POST`, `PUT`, `DELETE` y `OPTIONS`, y los encabezados `Content-Type` y `Authorization`. Los límites JSON y URL-encoded están en 100 MB; para los archivos multipart el límite efectivo lo establece Multer.

### Campos y trabajadores

Las importaciones guardan en `trabajos` `direccion`, `localidad`, `medidor`, `coordenada_x` y `coordenada_y`. `LECTURA` mapea dirección, localidad, medidor y coordenadas; `CORTE`/`REPOSICION` aceptan dirección, comuna/localidad y medidor. Se actualizan esos campos en reimportaciones.

La API mantiene `codigo` como contrato externo para trabajadores, pero las consultas SQL usan `rut`. Los esquemas base definen `rut` y `activo` en `trabajadores`.

Para bases existentes, ejecutar desde `backend/` con variables de conexión configuradas:

```sh
npm run migrate:trabajos-ubicacion
```

El script `backend/migrate-trabajos-ubicacion.js` agrega de forma idempotente las cinco columnas de ubicación. Esta migración no se ha ejecutado contra Aiven.

### Interfaz y verificaciones

La pantalla Angular incluye `LECTURA`, presenta un resumen específico para ese formato y utiliza `finalize` para restablecer el estado de carga tanto ante éxito como ante error. La notificación de éxito muestra los registros válidos y con errores; los errores de la API se muestran en la interfaz, y el resumen conserva el formato realmente importado aunque se cambie la selección.

Para archivos `LECTURA`, el mapeo de dirección normaliza mayúsculas, espacios y tildes, y usa el primer valor no vacío entre columnas equivalentes (por ejemplo `Direccion` y `DIRECCIÓN`).

Se verificaron la sintaxis de los módulos backend, el mapeo de columnas de dirección con XLSX de prueba y la compilación Angular. El build reportó que el bundle inicial excede el presupuesto configurado. No se ha probado una importación de 30.000/129.000 filas ni contra la base remota.

### Mejoras de Gestión de trabajos e importación (22-oct-2026)

#### Gestión de trabajos

- La API `GET /api/trabajos` pagina el listado con `limit` y `offset`; acepta páginas de hasta 1.000 registros y conserva 250 como valor predeterminado. La respuesta informa el total filtrado, el límite y el desplazamiento.
- La interfaz ofrece tamaños de página de 250, 500 y 1.000 filas, botones Anterior/Siguiente y el rango mostrado.
- La API también calcula los conteos de `PENDIENTES`, `CORTE`, `REPOSICION` y `FALLIDAS` sin aplicar la vista activa ni el límite de página. Los conteos sí respetan el rol y filtros de fecha/cuadrilla. La definición de cada conteo sigue la de sus pestañas: pendientes (`PENDIENTE`/`POR_REVISAR`), cortes y reposiciones completados, y fallidos (`FALLIDO`).
- Las pestañas muestran esos conteos junto a sus etiquetas.
- La columna de cuenta muestra la dirección. Cuando la dirección, localidad o medidor del trabajo están vacíos, la consulta busca el primer valor disponible de la misma cuenta, priorizando registros `LECTURA` y luego el ID más reciente.
- El filtro de cuadrilla admite coincidencias por nombre del trabajador, ID o código de cuadrilla.

#### Notificaciones y validación de importación

- Las alertas de importación permanecen visibles en pantalla y anuncian los errores y resultados a tecnologías de asistencia.
- El éxito muestra el número de registros guardados. Las importaciones parciales se distinguen como advertencia y presentan el número de filas válidas y rechazadas.
- Los archivos sin las columnas requeridas para `LECTURA`, `CORTE` o `REPOSICION` se rechazan con un mensaje de incompatibilidad. También se identifican acciones que corresponden claramente al otro formato entre `CORTE` y `REPOSICION`.
- Si no se guarda ninguna fila, la importación queda `FALLIDA` y la API responde con error y resumen, en vez de indicar éxito. Los errores durante el guardado se notifican como error de servidor.
- El resumen incluye registros realmente guardados y errores, y se conserva el tipo de archivo procesado aunque se cambie la selección.

#### Verificación

Se validaron los casos de mapeo y compatibilidad de archivos con XLSX de prueba, la consulta de conteos con filtros y la compilación del frontend. Las pruebas específicas de notificaciones de importación pasaron (2 pruebas). El build continúa advirtiendo que el bundle inicial excede el presupuesto de 500 kB; no se verificó contra la base remota.

## 14. Arquitectura, administración y despacho (15-16 nov-2026)

### Backend y base de datos

- Se reorganizó la API Express en rutas, controladores, repositorios y servicios. `backend/src/app.js` concentra la configuración de middleware y montaje de rutas; el servidor conserva la inicialización de la aplicación.
- Se incorporó el ejecutor de migraciones `backend/src/database/migrator.js`, que detecta archivos ordenados en `backend/src/database/migrations/`, registra las versiones aplicadas en `schema_migrations` y permite ejecutar `npm run migrate` desde `backend/`.
- Las migraciones incorporadas cubren el esquema base, la clave única `uk_tipo_aviso (tipo, aviso)`, el historial de cambios, la tabla de auditoría operativa, el estado activo de trabajadores, índices de consulta y la relación de líder de cuadrilla. Las migraciones `006` y `007` agregan índices para fecha, resultado, cuadrilla, trabajador, cuenta y aviso, y `lider_id` con referencia a trabajadores.
- La ingestión se separó en `excel.service.js` (lectura, normalización, validación y clasificación) e `importador-trabajos.service.js` (resolución de personal, persistencia, historial y resumen). La resolución de lectores y cuadrillas consulta en lote; los trabajos existentes se cotejan por `tipo + aviso` y se actualizan por lotes usando esa clave única.
- Las reimportaciones comparan campos del trabajo y agregan a `historial_cambios` los valores anterior y nuevo, asociados al `importacion_id` y al usuario. Las importaciones guardan métricas de filas válidas y rechazadas y usan transacciones; el archivo temporal se elimina al terminar tanto si la operación funciona como si falla.
- Se creó `registrarAuditoria` para insertar eventos en `auditoria_operaciones`. La tabla y el helper están disponibles; su invocación desde operaciones específicas debe confirmarse antes de asumir que cada operación queda registrada allí.

### Consulta de trabajos y compatibilidad móvil

- `GET /api/trabajos` utiliza un repositorio compartido para la consulta de oficina y móvil. Mantiene filtros por vista, tipo, resultado/estado, fechas, cuadrilla y búsqueda (`busqueda` o `q`), además de paginación mediante `limit` y `offset`.
- La paginación vigente admite de 1 a 1.000 filas, con 50 por defecto. La respuesta incluye filas, total filtrado, conteos por vista, límite y desplazamiento. Los conteos de las vistas respetan permisos y filtros comunes, pero no la vista ni la página seleccionadas.
- `TRABAJADOR` queda limitado a sus trabajos y recibe `403` si su cuenta no está asociada a un trabajador. `ADMIN`, `OFICINA` y `CONTADOR` pueden consultar globalmente y aplicar el filtro de cuadrilla. La asignación de trabajos está limitada a `ADMIN`, `OFICINA` y `CONTADOR`.
- Se mantuvo la forma de respuesta y los filtros que necesita el cliente móvil. El modelo Android incluye coordenadas, y sus pantallas de lista y detalle muestran la información del trabajo en modo de consulta; el detalle aclara que el registro de resultados aún no está habilitado.

### Gestión de usuarios, cuadrillas y líderes

- Se agregaron rutas protegidas `/api/usuarios`: `GET` para listar, `POST` para crear, `PUT /:id` para editar y cambiar contraseña, y `PATCH /:id/estado` para activar o desactivar. Solo `ADMIN` puede gestionarlas; las contraseñas se almacenan con bcrypt y la consulta de usuarios no incluye `password_hash`.
- La API de personal permite actualizar nombre, estado activo y líder de una cuadrilla, asignar o quitar trabajadores de cuadrillas y consultar los datos de sus líderes y trabajadores activos. La API mantiene `codigo` como alias de `rut` para compatibilidad con los clientes existentes.
- La pantalla `/usuarios` permite buscar y filtrar por rol, crear y editar cuentas, asociar una cuenta de trabajador con su ficha y activar o desactivar usuarios. La ruta y las acciones de administración quedan restringidas a `ADMIN`.
- Para migrar una base existente con el nuevo campo de líder se debe ejecutar `npm run migrate` desde `backend/`, con la conexión MySQL configurada.

### Asignación y despacho de trabajos

- Se incorporaron `PUT /api/trabajos/:id/cuadrilla` para asignación individual, `POST /api/trabajos/asignar-masivo` para asignación por lote y `GET /api/trabajos/cuadrillas-carga` para consultar la carga de cuadrillas activas.
- La asignación permite quitar la cuadrilla enviando `cuadrilla_id: null`, valida la existencia/actividad de la cuadrilla y registra en `historial_cambios` el cambio de `cuadrilla_id` con usuario y valores previo/nuevo. La asignación masiva registra los cambios por trabajo.
- El resumen de carga por cuadrilla incluye líder, trabajadores activos, trabajos pendientes y total de trabajos asignados.
- El panel de trabajos incorpora selección múltiple, asignación individual desde el inspector y despacho masivo desde un panel de acciones/modal. Al terminar, actualiza la lista y las métricas de cuadrilla. También presenta el líder y la carga operativa.

### Interfaz, rendimiento y configuración

- El listado de trabajos recibió una renovación visual siguiendo el sistema Apple Design del proyecto, con navegación lateral, búsqueda, indicadores de conteo, panel de detalle y acciones contextuales. Se corrigieron problemas de scroll y refresco visual en las interacciones del panel.
- Se añadieron filtros de búsqueda por aviso, cuenta, dirección y cuadrilla, filtros de fecha y controles de paginación. En la versión actual el selector ofrece 25, 50 y 100 filas; el backend admite hasta 1.000 y usa 50 por defecto. Esto reemplaza la configuración de 250/500/1.000 registrada para la versión del 22-oct-2026.
- La migración `006` agrega índices para apoyar filtros de fecha/estado, consultas por cuadrilla y trabajador y búsquedas por cuenta/aviso.
- La URL de API para desarrollo local es `http://localhost:3000/api`; el entorno de producción continúa apuntando a `https://api-sistema-trabajos.onrender.com/api`.
- El commit «Testeo para Vercel» no contiene cambios de archivos versionados. Por ello, no se registra aquí como una implementación de despliegue ni como confirmación de que la aplicación esté desplegada o validada en Vercel.

### Pruebas incorporadas

- Se agregaron pruebas de repositorio/API para los contratos de trabajos, filtros, carga de cuadrillas, asignación individual y despacho masivo.
- Se actualizaron y ampliaron pruebas Angular de los servicios y componentes de trabajos, autenticación e importación.
- La existencia de esas pruebas no implica que en esta actualización documental se hayan ejecutado. Tampoco se verificó aquí la aplicación de migraciones sobre una base remota ni un despliegue en Vercel.

## 15. Catálogo de fallidos y exportación de cierre diario (17-nov-2026)

### Migración y catálogo de motivos

- Se agregó la migración `008_add_motivos_fallo_and_cierre_fields.js`. Crea `motivos_fallo`, si no existe, y siembra 10 códigos canónicos: `CASA_CERRADA`, `SIN_ACCESO`, `NO_PERMITE`, `DIRECCION_NO_EXISTE`, `PERRO_BRAVO`, `MEDIDOR_OTRA_CIA`, `YA_CORTADO`, `SIN_MEDIDOR`, `FUGA_RIESGO` y `YA_CONECTADO`, con su ámbito `CORTE`, `REPOSICION` o `AMBOS`.
- La tabla también define `requiere_foto` y `activo`. A `trabajos` se agregan `motivo_fallo_id`, `observacion_fallo`, `lectura_medidor`, `numero_sello` y `evidencia_fotografica`.
- Para aplicar los cambios a una base de datos se debe ejecutar `npm run migrate` desde `backend/` con las variables de conexión configuradas.

### Exportación Excel de cierre

- Se agregó `GET /api/trabajos/exportar-cierre`, protegido por JWT y permitido para `ADMIN`, `OFICINA` y `CONTADOR`. Acepta filtros `fecha`, `tipo`, `alcance` y `cuadrilla_id`; por defecto el alcance es `EJECUTADOS` (completados y fallidos).
- El repositorio reúne los trabajos con datos de cuadrilla, líder y motivo. El servicio genera un `.xlsx` con hoja `CIERRE_DIARIO`, encabezados estables, anchos de columna y una fila indicativa cuando la búsqueda no encuentra registros. La respuesta se entrega como archivo descargable.
- La planilla actualmente genera **20 columnas**: `TIPO_ORDEN`, `AVISO`, `CUENTA_CONTRATO`, `DIRECCION`, `COMUNA`, `FECHA_EJECUCION`, `HORA_EJECUCION`, `CUADRILLA`, `LIDER_CUADRILLA`, `MEDIDOR`, `LECTURA_TERRENO`, `NUMERO_SELLO`, `ESTADO_FINAL`, `ACCION_EJECUTADA`, `CODIGO_FALLO`, `DESCRIPCION_FALLO`, `OBSERVACIONES`, `LATITUD_GPS`, `LONGITUD_GPS` y `EVIDENCIA_FOTOGRAFICA`.
- En Angular se agregó un modal para elegir fecha, tipo y alcance, revisar indicadores y descargar el Blob desde el endpoint. La descarga real está conectada al backend.
- Se ampliaron los presupuestos de compilación de Angular: 1 MB de advertencia y 2 MB de error para el bundle inicial, y 80/120 kB para estilos de componente.

### Documentación agregada

- Se formalizó el catálogo en `docs/adr/0003-catalogo-motivos-trabajos-fallidos.md` y se actualizaron las especificaciones locales de motivos, cierre y contrato de sincronización móvil.
- Se agregó `docs/research/ocr-reconocimiento-medidores-sellos.md` como investigación de alternativas OCR/visión. Es documentación de arquitectura y no una integración OCR implementada.

### Revisión del alcance y puntos por resolver

- La especificación del cierre habla de 19 columnas y la interfaz muestra “19 Col.”, pero la lista usada por el generador contiene 20. La prueba automatizada pasa, aunque su nombre también dice 19 y no verifica explícitamente la cantidad de encabezados. Se confirmó con la generación del archivo que salen 20; hay que acordar si el contrato correcto es 19 o 20 y alinear código, UI, prueba y especificación.
- La vista previa muestra valores fijos para los tres motivos más frecuentes (`8`, `4` y `2`), no un cálculo consultado a la base. El total estimado también se calcula desde los conteos del listado actual y puede no coincidir con la fecha, tipo, cuadrilla o alcance elegidos para exportar.
- El exportador mapea `FECHA_EJECUCION`/`HORA_EJECUCION` a `trabajos.fecha`/`trabajos.hora` y las columnas GPS a `coordenada_y`/`coordenada_x`. La migración no añade un timestamp de terreno ni campos GPS de cierre y no se encontró un flujo que los escriba como datos capturados durante la ejecución; no se debe asumir que sean fecha/hora o ubicación reales del cierre.
- La migración crea y precarga el catálogo. En una implementación posterior se agregaron `GET /api/trabajos/motivos-fallo`, `GET /api/trabajos/mis-asignaciones` y `POST /api/trabajos/sincronizar-batch`; el mapeo de sinónimos en la importación Excel y la selección del catálogo desde Android siguen pendientes.
- El endpoint de carga `POST /api/trabajos/:id/evidencias` continúa pendiente. El commit de sincronización no modifica archivos Android; Room, WorkManager, captura móvil de resultados/fotos y OCR siguen pendientes.
- La plantilla del modal usa `[style.width.%]` para el indicador de efectividad; debe trasladarse a una clase/estilo SCSS para cumplir la regla del proyecto de no declarar estilos en línea.

### Verificación

- Se ejecutó `node --test tests/excel-cierre.test.js` desde `backend/`: 1 prueba aprobada.
- Se generó un libro de cierre sin registros y se verificó que contiene 20 encabezados. No se probó la descarga con una base de datos real, ni se aplicó la migración `008` a una base remota.

## 16. Endpoints de sincronización móvil y consulta de catálogo (17-nov-2026)

### Rutas implementadas

- `GET /api/trabajos/motivos-fallo` requiere JWT. Lista solo motivos activos y acepta `ambito=CORTE` o `ambito=REPOSICION`, incluyendo los motivos `AMBOS`; un ámbito no reconocido responde `400`.
- `GET /api/trabajos/mis-asignaciones` requiere JWT y filtra por el `trabajador_id` o `cuadrilla_id` incluidos en el token. Por defecto devuelve trabajos `PENDIENTE` y `POR_REVISAR`; `incluir_ejecutados=true` omite ese filtro. Para un rol `TRABAJADOR` sin ninguna asociación responde `403`. Incluye los datos de trabajo, cuadrilla, líder, ubicación y campos de cierre.
- `POST /api/trabajos/sincronizar-batch` requiere JWT. Acepta resultados `COMPLETADO` o `FALLIDO`, valida IDs duplicados, formatos, rangos de coordenadas y longitudes de texto; los motivos de fallo deben existir, estar activos y aplicar al tipo de trabajo. `ADMIN` y `OFICINA` pueden sincronizar cualquier trabajo; otros usuarios deben estar asociados al trabajo o su cuadrilla.
- La sincronización se ejecuta en una transacción única. Actualiza los campos enviados; al registrar `FALLIDO` guarda el motivo y la observación (null si se omite), y al registrar `COMPLETADO` limpia ambos. Un fallo copia la descripción del catálogo a `accion` para mantener compatibilidad. `fecha_ejecucion` y `hora_ejecucion` se guardan en las columnas existentes `fecha` y `hora`; las coordenadas se guardan en `coordenada_x/y`. `evidencia_fotografica: null` no altera el valor existente.
- Cada campo que efectivamente cambia genera una fila en `historial_cambios` con valores previo/nuevo y `usuario_id`. También se registra en `auditoria_operaciones` el trabajo, resultado, campos modificados y la IP de origen, dentro de la misma transacción. Repetir un resultado sin cambios no duplica el historial ni la auditoría. Una validación de pertenencia/motivo o un error de escritura dentro de la transacción revierte el lote; errores de formato se rechazan antes de abrirla.

### Alcance pendiente

- La carga multipart de fotografías se difirió expresamente; estos endpoints no guardan archivos. `evidencia_fotografica` es solo el indicador booleano existente y no prueba por sí mismo que una imagen esté almacenada.
- El cliente Android y su persistencia offline se implementan en la sección 17. La importación Excel tampoco asigna aún códigos del catálogo mediante sinónimos.
- No se añadieron columnas nuevas para un timestamp independiente de terreno; fecha y hora de ejecución sobrescriben `trabajos.fecha` y `trabajos.hora`, respectivamente.

### Verificación

- Se ejecutó `node --test tests/trabajo-sync.test.js`: 8 pruebas aprobadas, incluyendo filtros de catálogo/asignaciones, validación, autorización, transacción, historial y protección JWT.
- No se ejecutó la migración `008` contra una base remota ni una sincronización real desde Android.

## 17. Sincronización offline-first y cierre en Android (17-nov-2026)

- Se agregaron DTOs y llamadas Retrofit para consultar el catálogo activo de motivos, las asignaciones del usuario y enviar resultados por lote. El Gson de la API admite booleanos MySQL serializados como `0/1` y booleanos JSON; el encabezado JWT se redacta de los logs.
- Room almacena trabajos, catálogo y estado local `SINCRONIZADO`/`PENDIENTE_SYNC`. La caché se separa por ID de usuario y una descarga no reemplaza cierres pendientes. Los motivos se filtran por ámbito, incluyendo siempre `AMBOS`.
- `SincronizarTrabajosWorker` requiere conectividad, usa el JWT de DataStore, reintenta errores de red/servidor y marca como sincronizados únicamente los IDs confirmados por el backend. La cola se agrega al guardar localmente y sobrevive a reinicios mediante WorkManager.
- La pantalla Compose permite cerrar trabajos como `COMPLETADO` (lectura y sello) o `FALLIDO` (motivo del catálogo local y observación). El resultado se guarda primero en Room, con fecha, hora y coordenadas actuales; la ubicación solicita permiso en tiempo de ejecución.
- Se agregaron pruebas unitarias para la conversión de booleanos del contrato y la forma del payload batch.

### Alcance pendiente

- La captura, compresión y carga de fotografías no se implementaron: el backend aún no tiene el endpoint multipart de evidencias, previamente diferido.
- No se agregó una ejecución periódica cada 15 minutos; la sincronización se encola al guardar y WorkManager la ejecuta al recuperar conectividad, de acuerdo con el alcance solicitado para esta implementación.
- No se validó la instalación en un dispositivo ni una sincronización contra el servicio remoto.

### Verificación

- `:app:testDebugUnitTest :app:assembleDebug`: compilación y pruebas unitarias aprobadas.
