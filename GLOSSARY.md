# Sistema de Trabajos

Plataforma operativa para la gestión, importación, asignación y seguimiento de trabajos técnicos de gas (cortes, reposiciones y lecturas) entre oficina y cuadrillas en terreno.

## Operaciones y Suministro

**Trabajo**:
Unidad operativa de servicio técnico en terreno, identificada de forma unívoca por la combinación de su tipo y aviso.
_Avoid_: Tarea, orden, ticket, faena

**Aviso**:
Identificador externo provisto por la empresa mandante que individualiza la solicitud de atención en terreno.
_Avoid_: Número de orden, ID de trabajo, correlativo

**Cuenta Contrato**:
Identificador unívoco del punto de suministro de gas y su relación comercial con el cliente.
_Avoid_: Cliente, contrato, número de cuenta, usuario

**Tipo de Trabajo**:
Categoría formal de la labor técnica operativa a ejecutar en el suministro (Corte, Reposición o Lectura).
_Avoid_: Servicio, categoría, clase de trabajo

**Corte**:
Trabajo técnico orientado a interrumpir el suministro de gas en la instalación mediante sello o caja.
_Avoid_: Desconexión, suspensión, baja de servicio

**Reposición**:
Trabajo técnico orientado a restablecer el suministro de gas previamente cortado.
_Avoid_: Reconexión, alta, habilitación de servicio

**Lectura**:
Trabajo técnico operativo consistente en registrar el índice de consumo y las condiciones físicas del medidor en terreno.
_Avoid_: Toma de estado, revisión de reloj, censo, toma de lectura

**Medidor**:
Dispositivo físico de medición de consumo de gas instalado en la dirección asociada a la cuenta contrato.
_Avoid_: Contador, reloj, aparato

## Clasificación y Estados

**Acción**:
Maniobra o evento específico reportado en terreno durante la atención de un aviso.
_Avoid_: Respuesta, observación, maniobra, gestión

**Resultado**:
Calificación unificada del trabajo derivada de las reglas de negocio (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`).
_Avoid_: Estatus, estado final, veredicto, condición

**Estado de Plataforma**:
Situación de despacho o flujo comunicada por el sistema externo (como `ASIGNADO`, `EN PLANIFICACION` o `EN RUTA`).
_Avoid_: Estado interno, fase comercial

## Organización en Terreno

**Cuadrilla**:
Unidad operativa móvil asignada a una zona o ruta para la ejecución física de trabajos.
_Avoid_: Brigada, grupo, equipo de trabajo, móvil

**Trabajador**:
Persona técnica acreditada que integra una cuadrilla y realiza o firma las acciones en terreno.
_Avoid_: Operario, técnico, chofer, empleado

## Gestión de Datos

**Importación**:
Lote de registros procesado desde planillas de cálculo para crear o actualizar trabajos en el sistema.
_Avoid_: Carga masiva, subida de archivo, sincronización externa

**Historial de Cambios**:
Registro de auditoría que preserva las modificaciones de estado o valores de un trabajo entre importaciones sucesivas.
_Avoid_: Log, bitácora de eventos, traza

## OCR y Cierre en Terreno

**Índice de Consumo**:
Valor numérico del medidor registrado durante una Lectura o cierre en terreno.
Puede ser reconocido por OCR y corregido manualmente por el Trabajador antes de confirmarse.
_Avoid_: Lectura OCR, consumo OCR, valor escaneado

**Cierre**:
Confirmación operativa desde Android de la ejecución de un Trabajo, acompañada de evidencia,
fecha real de terreno, ubicación GPS y resultado.
_Avoid_: Finalización, cierre final, envío offline

**Origen de Cierre**:
Procedencia que identifica quién registró el cierre de un Trabajo:
`EXCEL`, `ANDROID` u `OFICINA`.
_Avoid_: Fuente, autoría del estado, canal

**Evidencia**:
Fotografía comprimida asociada a un Cierre y almacenada por el servidor bajo su período.
_Avoid_: Imagen adjunta, foto de terreno

**Alerta de Discrepancia**:
Registro que compara valores de Excel con datos capturados en terreno, o detecta cambios de
Medidor, Resultado o Cuadrilla que requieren revisión.
_Avoid_: Incidencia, conflicto sin resolver, excepción
