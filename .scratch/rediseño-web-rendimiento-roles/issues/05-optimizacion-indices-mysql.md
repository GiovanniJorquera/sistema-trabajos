# Índices de base de datos MySQL para acelerar consultas de trabajos

Type: task
Status: resolved
Blocked by: 02

## Question

¿Qué índices compuestos o simples en la tabla `trabajos` (ej. `(fecha, resultado, tipo)`, `(cuadrilla_id, fecha)`) deben implementarse en una nueva migración para que las consultas con filtros complejos respondan en menos de 100 ms?

## Answer

Se implementó y aplicó exitosamente la migración `006_optimize_trabajos_indexes.js` con los siguientes 6 índices estratégicos:
1. `idx_trabajos_fecha_hora` `(fecha, hora)`: Acelera las consultas por rango de fechas y el ordenamiento cronológico por defecto (`ORDER BY fecha DESC, hora DESC`).
2. `idx_trabajos_resultado_tipo_fecha` `(resultado, tipo, fecha)`: Optimiza la consulta de métricas (KPIs) y las pestañas por estado (`CORTE` completado, `REPOSICION` completada, `FALLIDAS`, `PENDIENTES`).
3. `idx_trabajos_cuadrilla_fecha` `(cuadrilla_id, fecha)`: Optimiza el filtrado operativo por cuadrilla y fecha.
4. `idx_trabajos_trabajador_fecha` `(trabajador_id, fecha)`: Acelera las consultas que realiza la aplicación móvil Android para el técnico logueado.
5. `idx_trabajos_cuenta_contrato` `(cuenta_contrato)`: Permite búsquedas directas e instantáneas por número de cuenta de servicio.
6. `idx_trabajos_aviso` `(aviso)`: Permite resolver consultas directas por número de aviso sin depender del prefijo `tipo` de la clave única compuesta.

Las pruebas con `EXPLAIN` confirmaron que las consultas ahora utilizan los índices compuestos (`ref` index condition) en lugar de escaneos completos de tabla.
