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

**Líder de Cuadrilla**:
Trabajador designado formalmente a cargo de una cuadrilla con responsabilidad sobre la ejecución y reporte de los trabajos asignados.
_Avoid_: Jefe de grupo, capataz, supervisor

**Evidencia**:
Fotografía capturada en terreno a través de la aplicación móvil que respalda el resultado ejecutado en un trabajo (lectura de medidor, sello de corte o fachada).
_Avoid_: Foto, comprobante, archivo adjunto

**Auditoría IA**:
Evaluación automatizada de evidencias mediante modelos de visión y OCR para certificar la veracidad técnica antes de la consolidación de un trabajo.
_Avoid_: Revisión manual, inspección visual humana

**Sello**:
Dispositivo de seguridad numerado instalado durante una acción de corte para impedir la reconexión no autorizada del suministro de gas.
_Avoid_: Precinto, traba, candado

**Motivo de Fallo**:
Causal estandarizada y normalizada que justifica la imposibilidad técnica o física de ejecutar un trabajo en terreno.
_Avoid_: Razón de rechazo, excusa, observación
