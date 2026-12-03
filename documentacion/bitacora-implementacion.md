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
- `OFICINA`: acceso temporalmente bloqueado hasta implementar sus permisos.
- `ADMIN`: puede consultar globalmente o filtrar por cuadrilla.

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
- Devuelven `403` para `OFICINA` mientras no exista su tabla de permisos.
- Mantienen el acceso global de `ADMIN`.
- Permiten a `ADMIN` filtrar por cuadrilla.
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

## 14. OCR, cierres offline y alertas de discrepancia

### Backend

- Se agregó la migración `backend/migrate-ocr-esquema.js`, ejecutable con
  `npm run migrate:ocr-esquema`.
- La migración agrega `origen_cierre`, `cerrado_en`, `numero_sello` y `observacion`
  a `trabajos`, y crea `lecturas_ocr`, `alertas_discrepancia` e amplía
  `historial_cambios` con referencias a alertas y usuarios.
- `POST /api/trabajos/:id/cierre` recibe fotografía, GPS, fecha de terreno,
  resultado, acción, índice OCR, índice confirmado, medidor detectado y número
  de sello. El campo multipart es `foto` y el payload puede enviarse en `datos`
  o `payload`.
- El cierre es idempotente mediante `client_event_id`.
- Las fotografías se almacenan bajo `UPLOADS_DIR/YYYYMM/` y se sirven desde
  `/api/evidencias/:periodo/:archivo` con autenticación JWT.
- `GET /api/alertas` entrega alertas filtrables y el contador de pendientes.
- `POST /api/alertas/:id/resolver` permite aprobar o descartar medidores,
  mantener terreno, aceptar Excel o reabrir trabajos, dejando auditoría en
  `historial_cambios`.
- `GET /api/trabajos/exportar` genera un reporte `.xlsx` de novedades de
  cierres, lecturas, medidores y evidencias.
- Las reimportaciones protegen cierres con `origen_cierre = ANDROID` y generan
  discrepancias ante conflictos finales de resultado o cuadrilla.

### Frontend web

- La vista de trabajos incluye la pestaña `Alertas pendientes`, un contador,
  filtros por estado y tipo, y panel comparativo con evidencia fotográfica,
  lectura OCR, GPS, hora y datos Excel vs. terreno.
- Las resoluciones disponibles se envían desde el panel lateral/modal y se
  registra la observación opcional del supervisor.
- Se agregó descarga de `novedades-trabajos.xlsx` con filtros de fecha y tipo.
- El servicio Angular obtiene evidencia mediante la ruta autenticada de
  evidencias.

### Android

- La aplicación usa CameraX y ML Kit Text Recognition v2 bundled para OCR
  100% offline del índice de consumo.
- El campo reconocido sigue siendo editable por el trabajador. El cierre exige
  fotografía, GPS y validación/corrección del medidor.
- El formulario admite acciones canónicas de lectura y número de sello opcional
  en cortes.
- Los trabajos se presentan separados en `Mi Ruta` y `Apoyo a Cuadrilla`.
- Room persiste la cola `cierres_pendientes` y el caché de trabajos.
- WorkManager sincroniza cierres pendientes al recuperar conectividad.
- El trabajo se oculta de la lista pendiente local al encolar el cierre.
- Solo después de una respuesta HTTP exitosa se marca el cierre como sincronizado
  y se elimina su fotografía local.
- La ubicación se obtiene con `FusedLocationProviderClient` y se solicitan
  permisos de cámara y ubicación.

### Pruebas existentes

- Backend: pruebas Node para migración OCR, cierres/evidencias, protección de
  importaciones, alertas y exportación.
- Android: pruebas JUnit para repositorios, clasificación OCR, cola/sync,
  ViewModels, caché y separación de rutas. Existe una prueba de contexto
  instrumentada.
- Web: pruebas Angular para servicios y componente de trabajos, incluyendo
  alertas y exportación.

### Pendientes y limitaciones

- Ejecutar la migración OCR contra la base remota antes de desplegar el backend.
- Probar una carga completa con datos reales y verificar el almacenamiento físico
  de `UPLOADS_DIR`.
- Continuar verificando la sincronización con red real y dispositivos físicos.
- Mantener el presupuesto del bundle Angular bajo vigilancia; el build aún puede
  advertir por exceder el tamaño inicial configurado.

## 3 de diciembre de 2026 · Candidata Capstone DITECSA

La demo usa un perfil Windows local con API, Angular y MySQL aislados, datos ficticios y un APK independiente mediante ADB reverse. El recorrido de Oficina se ejecutó en Edge contra MySQL real. La identificación de la candidata y los pasos para iniciar, respaldar y recuperar el perfil están en la [guía Capstone](DEMO-CAPSTONE-DITECSA.md).

El ensayo confirmó 2 filas válidas, 1 rechazada, despacho, un único Cierre con Evidencia tras perder la respuesta, revisión y resolución de la Alerta y lectura de ambos reportes. Se corrigieron el acceso directo a rutas locales, las Evidencias bajo directorios ocultos, la espera al detener MySQL, la navegación de OFICINA y el retorno a Login al rechazar un JWT.

Pasaron 21 pruebas de Angular, 36 de backend y 46 unitarias de Android. El AVD de pruebas quedó en estado offline en ADB. El SQL de Room 1→3 y 2→3 pasó en SQLite y la instrumentación quedó compilada para ejecutar en un dispositivo autorizado.

## 3 de diciembre de 2026 · Recuperación del entorno habitual

La Oficina integrada puede consultar Aiven desde el computador local. Este acceso se mantiene en solo lectura en HTTP y en MySQL mientras se prepara la actualización pública. El backend publicado y el APK habitual siguen apuntando a Render. La API publicada responde en salud general y devuelve HTTP 500 en salud de MySQL y en el intento autenticado.

Desde el worktree de integración, inicia cada comando en una terminal distinta. El iniciador usa los valores de conexión del archivo privado del entorno habitual y el certificado CA de Aiven. Genera una firma JWT independiente y temporal para el proceso de consulta local.

```powershell
node backend/tools/iniciar-consulta-ditecsa.js "C:/Proyectos/sistema-trabajos/backend/.env" "$env:USERPROFILE/Downloads/ca.pem"
npm.cmd --prefix web-oficina start -- --configuration local --host 127.0.0.1 --port 4200
```

Abre `http://127.0.0.1:4200/login`. `/api/health` devuelve `modo: solo_lectura` y `/api/health/db` permite comprobar la conexión real. El proxy local comunica con `127.0.0.1:3000`. Los builds habituales de Angular y Android conservan la URL HTTPS de Render.

Para alternar a Capstone, detén los procesos locales del entorno habitual desde sus terminales y libera el puerto 4200. Capstone usa su propia instancia MySQL, cuentas y Evidencias, y se inicia manualmente.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Iniciar -Perfil presentacion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Detener -Perfil presentacion
```

### Base habitual

MySQL Aiven 8.4.11, esquema `defaultdb`, TLS 1.3 verificando identidad con la CA del proyecto. Se hizo un volcado consistente privado de 12 tablas y se restauró en una instancia independiente. Se ensayaron las migraciones dos veces en la copia. En la base real sólo se aplicaron 002 y 003. Los conteos, hashes de cuentas, roles, líderes y cuatro referencias fotográficas coincidieron antes y después.

- 002 agregó `usuarios.version_sesion` y `lecturas_ocr.usuario_id`. La titularidad de las lecturas heredadas permanece sin asignar.
- 003 agregó `accion`, `alerta_id`, `valor_anterior` y `observacion` al Historial de Cambios. Las entradas históricas mantienen `valor_previo` y `fecha`.
- 001 queda pendiente. El esquema aún usa `cuadrillas.lider_id`. Cinco de las seis asignaciones heredadas no cumplen la regla integrada de Trabajador activo en la Cuadrilla. La vista de consulta muestra las referencias existentes mientras se concilian los casos.
- Hay tres cuentas activas con rol `TECNICO`, ausente de la matriz de la rama. Cualquier equivalencia requiere aprobación antes de cambiar el rol o dar acceso.
- Los números de serie de Excel se convierten al consultar, ordenar, filtrar y exportar fechas. El valor original permanece en MySQL.

Los cuatro archivos de Evidencia referenciados en Aiven no aparecieron en las ubicaciones locales revisadas y la API publicada no permitió un login para probar su descarga autenticada. Las referencias permanecen intactas. Cuando esa ruta no entrega una foto por `404`, Angular muestra que la Evidencia no está disponible y mantiene visibles los datos de la Alerta.

### Almacenamiento futuro de Evidencias

R2 es un candidato para guardar las nuevas fotografías en un bucket privado usando su API compatible con S3. Mantén las claves de objeto `YYYYMM/trabajo-ID-UUID.jpg`, `foto_url` y el endpoint actual. El backend comprobaría JWT y alcance sobre el Trabajo antes de leer y transmitir el JPEG. Un objeto inexistente conserva el `404` y un fallo temporal debe producir un error recuperable. El recibo del Cierre puede emitirse después de persistir el objeto y confirmar MySQL. Prueba la limpieza de objetos huérfanos y la repetición del mismo evento en un entorno aislado.

Para la prueba local, usa el endpoint S3 de Wrangler y compara las operaciones de escritura, lectura y borrado con el contrato vigente. Para un despliegue futuro usa un token limitado al bucket, una política de retención aprobada y un plan de recuperación independiente del SQL. El tramo gratuito tiene límites y requiere habilitar R2 en la cuenta. [Documentación S3 de R2](https://developers.cloudflare.com/r2/get-started/s3/) · [Desarrollo local de R2](https://developers.cloudflare.com/r2/local-development/) · [Precios de R2](https://developers.cloudflare.com/r2/pricing/)
