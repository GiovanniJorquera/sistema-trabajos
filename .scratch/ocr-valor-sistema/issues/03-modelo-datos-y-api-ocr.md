# Modelo de datos, API REST y guardas de concurrencia

Type: grilling
Status: resolved
Blocked by: 01, 02

## Question

Con las reglas de negocio y el flujo de oficina cerrados, definir el diseño técnico exacto en Backend y Base de Datos MySQL:

1. ¿Qué tablas y columnas se agregan o modifican (ej. `origen_cierre`, `lecturas_ocr`, `alertas_discrepancia`, `client_event_id` para idempotencia)?
2. ¿Cómo será el contrato de los endpoints REST para sincronización offline, subida de fotos y protección del `ON DUPLICATE KEY UPDATE` en `import.routes.js`?

## Answer

1. **Extensión de `trabajos` y tabla separada `lecturas_ocr`**:
   - En `trabajos`: agregar `origen_cierre ENUM('EXCEL', 'ANDROID', 'OFICINA') DEFAULT 'EXCEL'`, `cerrado_en DATETIME NULL` y `numero_sello VARCHAR(50) NULL`.
   - Nueva tabla `lecturas_ocr`: `id`, `trabajo_id` (FK), `client_event_id` (`VARCHAR(64) UNIQUE` para idempotencia offline), `indice_consumo`, `indice_ocr_sugerido`, `medidor_detectado`, `foto_url`, `gps_lat`, `gps_lng`, `trabajador_id`, `capturado_en`, `observacion`, `created_at`.
2. **Tabla `alertas_discrepancia`**:
   - Campos: `id`, `trabajo_id` (FK), `importacion_id` (FK nullable), `lectura_ocr_id` (FK nullable), `tipo_alerta ENUM('MEDIDOR_DISCREPANTE', 'MEDIDOR_NUEVO', 'CONFLICTO_RESULTADO', 'CONFLICTO_CUADRILLA')`, `estado ENUM('PENDIENTE', 'RESUELTA', 'DESCARTADA') DEFAULT 'PENDIENTE'`, `valor_excel`, `valor_terreno`, `resolucion`, `observacion_supervisor`, `resuelto_por_usuario_id`, `resuelto_en`, `created_at`.
3. **Guardas en `import.routes.js`**:
   - `ON DUPLICATE KEY UPDATE` usa `IF(origen_cierre = 'ANDROID', columna_actual, VALUES(columna))` en `resultado`, `accion`, `cuadrilla_id`, `trabajador_id`, `origen_cierre` y `cerrado_en`.
   - Si el registro existente tiene `origen_cierre = 'ANDROID'` y el Excel trae estados intermedios (`PENDIENTE`/`EN RUTA`), se ignoran; si trae un `resultado` final distinto o cambio de `cuadrilla_id`, se inserta una alerta en `alertas_discrepancia`.
4. **Contratos REST**:
   - **Android Sync**: `POST /api/trabajos/:id/cierre` (`multipart/form-data` con foto comprimida + payload JSON incluyendo `client_event_id` UUID, `cerrado_en`, `gps_lat`, `gps_lng`, `indice_consumo`, `medidor_detectado`, `numero_sello`, `accion`, `resultado`). Idempotente por `client_event_id` (reintentos devuelven `200 OK` sin duplicar).
   - **Web-Oficina**: `GET /api/alertas` (con filtros), `POST /api/alertas/:id/resolver` (`APROBAR_MEDIDOR` | `DESCARTAR` | `MANTENER_TERRENO` | `ACEPTAR_EXCEL` | `REABRIR_TRABAJO`) y `GET /api/trabajos/exportar` (`.xlsx`).
