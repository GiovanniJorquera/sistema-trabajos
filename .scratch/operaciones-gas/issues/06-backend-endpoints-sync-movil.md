# Implementación de Endpoints Backend para Sincronización Móvil

Type: task
Status: open
Blocked by: 02

## Goal

Implementar en el backend Node.js Express los endpoints definidos en el contrato de sincronización móvil (ADR 0002):
1. `GET /api/trabajos/mis-asignaciones`: Filtrado estricto por la cuadrilla a la que pertenece el `trabajador_id` del token JWT y fecha en curso.
2. `POST /api/trabajos/sincronizar-batch`: Procesamiento en lote e idempotente de resultados de trabajo (`COMPLETADO` / `FALLIDO`), actualización de estado y registro en `historial_cambios` y `auditoria_operaciones`.
3. `POST /api/trabajos/:id/evidencias`: Carga de fotografías (`multipart/form-data`) con metadatos de geolocalización y tipo de evidencia.
