# Módulo de gestión y administración de usuarios

Type: prototype
Status: resolved
Blocked by: 03

## Question

¿Cómo debe estructurarse la interfaz administrativa de gestión de usuarios en `web-oficina` (listado, alta de usuario, selector de rol ADMIN/CONTADOR/TRABAJADOR, asignación de cuadrilla y reseteo de contraseña) y su API segura `/api/usuarios`?

## Answer

Se implementó de extremo a extremo el módulo de administración y control de usuarios:

### 1. Backend (`/api/usuarios`)
- Archivo `backend/src/routes/usuario.routes.js` montado en `app.js`.
- Protegido por `verificarToken` y `permitirRoles("ADMIN")`.
- `GET /api/usuarios`: Consulta usuarios con datos del trabajador y cuadrilla asociada, omitiendo `password_hash` por seguridad.
- `POST /api/usuarios`: Permite registrar cuentas con roles `ADMIN`, `CONTADOR`, `TRABAJADOR` u `OFICINA`, validando unicidad de nombre de usuario y encriptando contraseñas con `bcryptjs`.
- `PUT /api/usuarios/:id`: Permite modificar roles, técnico vinculado y actualizar contraseñas opcionalmente.
- `PATCH /api/usuarios/:id/estado`: Conmuta el estado activo/inactivo de las cuentas.

### 2. Frontend (`web-oficina`)
- Servicio `UsuarioService` en `web-oficina/src/app/core/services/usuario.ts`.
- Componente `UsuariosComponent` en la ruta `/usuarios` con guardia de autenticación:
  - Listado de usuarios con buscador en tiempo real y selector de filtro por rol.
  - Badges visuales por rol y estado (`ACTIVO` / `INACTIVO`).
  - Botón para activar/desactivar cuentas en un solo clic.
  - Drawer modal lateral para crear o editar usuarios, con selector dinámico de técnicos de terreno cuando se escoge el rol `TRABAJADOR`.
  - Integración en la barra lateral izquierda accesible para administradores.
