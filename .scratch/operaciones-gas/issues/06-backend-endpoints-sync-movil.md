# Implementación de Endpoints Backend para Sincronización Móvil

Type: task
Status: resolved
Blocked by: 02

## Goal

Implementar en el backend Node.js Express los endpoints definidos en el contrato de sincronización móvil (ADR 0002):
1. `GET /api/trabajos/mis-asignaciones`: Filtrado estricto por la cuadrilla a la que pertenece el `trabajador_id` del token JWT y fecha en curso.
2. `POST /api/trabajos/sincronizar-batch`: Procesamiento en lote e idempotente de resultados de trabajo (`COMPLETADO` / `FALLIDO`), actualización de estado y registro en `historial_cambios` y `auditoria_operaciones`.
3. `POST /api/trabajos/:id/evidencias`: Carga de fotografías (`multipart/form-data`) con metadatos de geolocalización y tipo de evidencia.
4. `GET /api/catalogos/motivos-fallo`: Catálogo canónico de causales contractuales para sincronización offline en móvil (ADR 0003).

## Resolution

- **Migración 009 (`009_create_evidencias_table.js`):** Creada la tabla relacional `evidencias` con FK a `trabajos(id)` ON DELETE CASCADE, tipo de evidencia (`MEDIDOR`, `SELLO`, `FACHADA`, `IMPEDIMENTO`, `OTRO`), almacenamiento de archivo en `backend/uploads/evidencias/`, coordenadas GPS (`latitud`, `longitud`) y timestamp de captura.
- **Ruta y Controlador de Catálogo:** Implementado `GET /api/catalogos/motivos-fallo` en `catalogo.routes.js` y `catalogo.controller.js` con filtro opcional por `tipo` de trabajo (`CORTE` / `REPOSICION`).
- **Jornada de Cuadrilla (`GET /api/trabajos/mis-asignaciones`):** Implementado en `TrabajoRepository.obtenerMisAsignaciones` con resolución del `cuadrilla_id` por token o consulta activa de `trabajadores`, y filtro por fecha en curso o parámetro `fecha`.
- **Sincronización en Batch Idempotente (`POST /api/trabajos/sincronizar-batch`):** Implementado en `TrabajoRepository.sincronizarBatch`, procesando `COMPLETADO` (medidor, sello, coordenadas, `accion = 'COMPLETADO'`) y `FALLIDO` (resolución de `motivos_fallo`, `accion = descripcion`, `observacion_fallo`), trazabilidad inmutable en `historial_cambios` y evento en `auditoria_operaciones`.
- **Carga de Evidencias (`POST /api/trabajos/:id/evidencias`):** Configurado con `multer` a disco, persistencia en tabla `evidencias`, actualización de flag `trabajos.evidencia_fotografica = 1` y auditoría.
- **Tests Automatizados TDD:** 4 tests de integración agregados en `backend/tests/sync-movil.test.js`, ejecutándose satisfactoriamente con 18/18 pruebas verdes en todo el backend.
