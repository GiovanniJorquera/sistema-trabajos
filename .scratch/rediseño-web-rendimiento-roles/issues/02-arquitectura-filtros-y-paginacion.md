# Arquitectura de filtros unificados y paginación rápida

Type: task
Status: resolved

## Question

¿Cómo se unifica la estructura de filtros en el frontend (`web-oficina`) y backend (`trabajo.repository.js`) para soportar búsqueda rápida de texto libre (aviso, cuenta contrato, dirección), filtros de selección múltiple (tipo, resultado, cuadrilla) y paginación ágil por servidor con límite por defecto de 25/50 registros?

## Answer

Se unificó el contrato de parámetros de consulta entre backend y frontend:
1. **Paginación Ligera en Servidor**: El límite por defecto en `trabajo.repository.js` se redujo de 250 a 50 filas (`paginacion.limit = 50`), compatible con selectores de 25, 50 y 100 registros.
2. **Búsqueda por Texto Libre (`busqueda` / `q`)**: Se integró en `trabajo.controller.js` y `trabajo.repository.js`, evaluando coincidencias en aviso, cuenta contrato, dirección del suministro y nombre de cuadrilla mediante SQL parametrizado (`t.aviso LIKE ? OR t.cuenta_contrato LIKE ? ...`).
3. **Soporte de Roles Ampliado**: Se habilitó el acceso de consulta global para `CONTADOR` junto con `ADMIN` y `OFICINA` en `trabajo.repository.js`.
4. **Frontend Sincronizado**: `TrabajoService.obtenerTrabajos` envía `busqueda`, `vista`, `tipo`, `resultado`, `fecha_desde`, `fecha_hasta`, `cuadrilla` y paginación (`limit`, `offset`), permitiendo búsquedas completas en base de datos al presionar Enter o filtrar, manteniendo los contadores de KPIs actualizados por rango.
