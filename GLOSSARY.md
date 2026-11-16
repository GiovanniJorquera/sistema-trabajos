# Sistema Trabajos

Plataforma de gestión, asignación y auditoría de trabajos en terreno de corte y reposición de gas.

## Language

**Trabajo**:
Unidad indivisible de intervención técnica en terreno identificada únicamente por la combinación de su tipo y número de aviso.
_Avoid_: Orden, tarea, servicio

**Tipo de Trabajo**:
Naturaleza operativa de la orden, restringida estrictamente a CORTE o REPOSICION.
_Avoid_: Categoría, clase

**Resultado**:
Estado de cierre operativo de un trabajo determinado por reglas de negocio: COMPLETADO, FALLIDO, PENDIENTE o POR_REVISAR.
_Avoid_: Estado final, situación

**Cuadrilla**:
Unidad operativa compuesta por uno o varios trabajadores asignados a una zona o vehículo.
_Avoid_: Equipo, grupo

**Rol**:
Nivel de autorización asignado a una cuenta de usuario en el sistema: ADMIN, CONTADOR, TRABAJADOR u OFICINA.
_Avoid_: Perfil, permiso, tipo de usuario

**Administrador**:
Usuario con rol ADMIN que posee acceso total a la configuración del sistema, gestión de usuarios, personal e importaciones.
_Avoid_: Superusuario, root

**Contador**:
Usuario con rol CONTADOR orientado a la reportería financiera y auditoría de trabajos completados con acceso de solo lectura.
_Avoid_: Auditor, revisor de cuentas

**Trabajador**:
Técnico de terreno vinculado a una cuadrilla que interactúa primariamente a través de la aplicación móvil para ejecutar trabajos.
_Avoid_: Operario, técnico, chofer
