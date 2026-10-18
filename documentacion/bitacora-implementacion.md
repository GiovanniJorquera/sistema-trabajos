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

El procesador:

- Lee archivos Excel en memoria.
- Detecta encabezados tolerando mayúsculas, espacios y tildes.
- Normaliza acciones y estados.
- Clasifica cada registro como:
  - `COMPLETADO`
  - `FALLIDO`
  - `PENDIENTE`
  - `POR_REVISAR`
- Valida columnas obligatorias.
- Convierte fechas y horas.
- Devuelve un resumen de resultados.

Columnas mínimas requeridas:

```text
AVISO
ACCION
CUADRILLA
```

### Persistencia

La ruta de importación ahora:

- Crea un registro en `importaciones`.
- Resuelve la cuadrilla por ID o por nombre.
- Inserta trabajos nuevos.
- Actualiza trabajos existentes usando `tipo + aviso`.
- Cuenta registros válidos y con error.
- Usa transacciones MySQL.
- Ejecuta `commit` si todo termina correctamente.
- Ejecuta `rollback` si ocurre un error.

La tabla `trabajos` tiene restricciones únicas para evitar duplicados por tipo y aviso.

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
- Confirmar si la importación debe permitir únicamente cuadrillas existentes o crearlas automáticamente.
- Cambiar el nombre `/preview` a `/importar` en una futura migración si se desea que la URL refleje la persistencia real.
