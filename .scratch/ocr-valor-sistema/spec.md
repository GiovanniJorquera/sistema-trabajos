# Especificación: OCR de Índice de Consumo, Enriquecimiento de Catastro y Cierre Offline en Terreno

Status: ready-for-agent

## Problem Statement

Actualmente los trabajos de `Lectura`, `Corte` y `Reposición` se planifican mediante `Importación` de planillas Excel y la aplicación Android solo actúa como visor de consulta, sin capacidad para capturar lecturas ni cerrar trabajos en terreno. Esto genera tres problemas operativos clave:

1. **Dependencia de digitación manual y falta de evidencia**: Los índices de consumo, cambios físicos de `Medidor` y sellos en `Corte` se reportan fuera de línea o en papel, exponiendo al sistema a errores de transcripción y pérdida de trazabilidad fotográfica y geográfica.
2. **Pérdida o sobreescritura de trabajo en terreno**: Las reimportaciones posteriores de Excel con estados intermedios (`PENDIENTE` / `EN RUTA`) o colisiones mensuales de `Aviso` en `Lectura` sobreescriben cierres reales ya ejecutados por un `Trabajador`, o pierden el historial mensual de cada `Cuenta Contrato`.
3. **Falta de visibilidad y resolución de discrepancias**: Cuando un `Trabajador` detecta un `Medidor` distinto o faltante en terreno, o cuando una `Importación` contradice un cierre de Android, `web-oficina` no cuenta con un flujo estructurado para revisar la evidencia, resolver conflictos o exportar las novedades a la empresa mandante.

## Solution

Transformar la plataforma (Android → Backend → `web-oficina`) en un flujo operativo cerrado y offline-first centrado en la captura OCR de **Índice de Consumo**:

1. **Captura OCR asistida y cierre offline-first en Android**: El `Trabajador` visualiza su ruta separada entre **"Mi Ruta"** y **"Apoyo a Cuadrilla"**, captura el índice de consumo con **CameraX + ML Kit Text Recognition v2 (on-device, 100% offline)** en un campo editable (human-in-the-loop) junto a la foto comprimida, GPS real, confirmación/corrección manual de `Medidor` y `Número de Sello` opcional en `Corte`. Los cierres se encolan localmente en Room y se sincronizan vía WorkManager al recuperar conectividad.
2. **Reglas unificadas, protección de origen y modelo de datos en Backend**: `Lectura` adopta el vocabulario canónico de `Resultado` (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`) y clave única por periodo (`idServicio-YYYYMM`) cuando no exista folio. Todo cierre desde terreno registra `origen_cierre = ANDROID` y queda protegido frente a `Importación` posteriores; la evidencia vive en `lecturas_ocr` (idempotente por `client_event_id`) con fotos en disco local, y las discrepancias generan registros en `alertas_discrepancia`.
3. **Bandeja de alertas, resolución y exportación en `web-oficina`**: La vista de `Trabajos` incorpora una pestaña **"Alertas pendientes"** con badge contador y un panel comparativo lado a lado (foto de evidencia + lectura OCR + Excel vs. Terreno) para aprobar/descartar actualizaciones de `Medidor`, resolver conflictos Excel vs. Terreno o reabrir trabajos para reintento, además de exportar reportes `.xlsx` filtrables para la empresa mandante.

## User Stories

1. As a `Trabajador`, I want to see my assigned `Trabajo` items separated into "Mi Ruta" and "Apoyo a Cuadrilla", so that I can focus on my own route while helping teammates in the same `Cuadrilla` when needed.
2. As a `Trabajador`, I want to capture a photo of the `Medidor` with an on-device OCR overlay that pre-fills the **Índice de Consumo** even without internet signal, so that I avoid manual typing errors in the field.
3. As a `Trabajador`, I want to edit the OCR-suggested **Índice de Consumo** before confirming the closure, so that I can correct any misread digit immediately against the photo.
4. As a `Trabajador`, I want to confirm whether the physical `Medidor` matches the system record or enter the actual `Medidor` if it differs or was missing, so that catastro discrepancies are flagged to the office.
5. As a `Trabajador`, I want to select a canonical `Acción` for `Lectura` (`LECTURA EFECTIVA` or failure causes such as `CASA CERRADA`, `SIN ACCESO`, `MEDIDOR ILEGIBLE`, `SIN MEDIDOR`, `OBSTACULO / PELIGRO`), so that failed attempts are properly classified.
6. As a `Trabajador`, I want to optionally enter a `Número de Sello` when closing a `Corte`, so that sealing evidence is recorded alongside the photo and reading.
7. As a `Trabajador`, I want the app to automatically attach real GPS coordinates and the actual field timestamp (`cerrado_en`) when I close a `Trabajo`, so that the closure reflects true field execution time and location.
8. As a `Trabajador`, I want closures and compressed photos to be queued locally when offline and disappear from my pending list immediately, so that I can keep working uninterrupted without repeating jobs.
9. As a `Trabajador`, I want the queued closures to sync automatically when connectivity returns without duplicating records on network retries, so that I never lose field work.
10. As an administrator importing spreadsheets, I want `Lectura` rows without an external folio to build a period-scoped `Aviso` (`idServicio-YYYYMM`), so that monthly readings for the same `Cuenta Contrato` do not collide or overwrite past months.
11. As an administrator importing spreadsheets, I want `Lectura` imports to derive `cuadrilla_id` from the assigned `Trabajador` and map `Clave Lect.` into canonical `Resultado` values (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`) while storing `Clave Obs.` as a note, so that all work types share one consistent classification model.
12. As an administrator importing spreadsheets, I want re-imports with intermediate states (`PENDIENTE` / `EN RUTA`) to never overwrite a `Trabajo` already closed with `origen_cierre = ANDROID`, so that field progress is preserved.
13. As a supervisor in `web-oficina`, I want an alert to be raised automatically whenever a subsequent `Importación` brings a conflicting final `Resultado` or `Cuadrilla` change for a `Trabajo` closed by Android, so that I can review the conflict instead of silently losing data.
14. As a supervisor in `web-oficina`, I want a dedicated "Alertas pendientes" tab with a pending counter in the `Trabajos` view, so that I can quickly spot catastro discrepancies and import conflicts.
15. As a supervisor in `web-oficina`, I want to open a side-by-side comparison panel showing the field photo, OCR reading, GPS/timestamp, and Excel vs. Terreno values, so that I have full context to make a decision.
16. As a supervisor in `web-oficina`, I want to approve a `Medidor` update or discard it (keeping the Excel value) with an optional note recorded in `Historial de Cambios`, so that the catastro stays accurate and audited.
17. As a supervisor in `web-oficina`, I want to resolve Excel vs. Terreno conflicts by choosing "Mantener Terreno", "Aceptar Excel", or "Reabrir para reintento" (returning the `Trabajo` to `PENDIENTE` while preserving prior evidence), so that serious discrepancies can be corrected or re-dispatched.
18. As a supervisor in `web-oficina`, I want to export a filterable `.xlsx` report of closures, OCR readings, `Medidor` updates, and photo references, so that I can deliver validated field results back to the client company.

## Implementation Decisions

- **Vocabulario y clasificación unificada para `Lectura`**:
  - `Lectura` adopta estrictamente los cuatro valores canónicos de `Resultado` (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`), eliminando `"EXITOSO"`.
  - Catálogo de `Acción` para `Lectura`: `LECTURA EFECTIVA` → `COMPLETADO`; `CASA CERRADA`, `SIN ACCESO`, `MEDIDOR ILEGIBLE`, `SIN MEDIDOR`, `OBSTACULO / PELIGRO` → `FALLIDO`; cualquier `Clave Lect.` desconocida en `Importación` → `POR_REVISAR`. `Clave Obs.` se almacena como observación sin alterar `Resultado`.
  - Cuando una planilla de `Lectura` no incluya folio/`Aviso` propio, se construye la clave por periodo (`idServicio-YYYYMM`) para preservar el historial mensual por `Cuenta Contrato`.
  - Al importar `Lectura`, se deriva `cuadrilla_id` desde el `Trabajador` asignado.
- **Modelo de datos MySQL**:
  - Extender la tabla `trabajos` con `origen_cierre` (`ENUM('EXCEL', 'ANDROID', 'OFICINA') DEFAULT 'EXCEL'`), `cerrado_en` (`DATETIME NULL`) y `numero_sello` (`VARCHAR(50) NULL`).
  - Crear la tabla `lecturas_ocr` vinculada a `trabajos` con `client_event_id` (`VARCHAR(64) UNIQUE`) para idempotencia offline, `indice_consumo`, `indice_ocr_sugerido`, `medidor_detectado`, `foto_url`, `gps_lat`, `gps_lng`, `trabajador_id`, `capturado_en` y `observacion`.
  - Crear la tabla `alertas_discrepancia` vinculada a `trabajos` (y referencias opcionales a `importaciones` y `lecturas_ocr`) con `tipo_alerta` (`MEDIDOR_DISCREPANTE`, `MEDIDOR_NUEVO`, `CONFLICTO_RESULTADO`, `CONFLICTO_CUADRILLA`), `estado` (`PENDIENTE`, `RESUELTA`, `DESCARTADA`), `valor_excel`, `valor_terreno`, `resolucion`, `observacion_supervisor`, `resuelto_por_usuario_id` y `resuelto_en`.
- **Protección de concurrencia en `Importación` y API REST**:
  - En el `INSERT ... ON DUPLICATE KEY UPDATE` de importaciones, proteger las columnas críticas mediante `IF(origen_cierre = 'ANDROID', columna_actual, VALUES(columna))` para `resultado`, `accion`, `cuadrilla_id`, `trabajador_id`, `origen_cierre` y `cerrado_en`. Si el registro existente tiene `origen_cierre = 'ANDROID'`, los estados intermedios del Excel (`PENDIENTE` / `EN RUTA`) se ignoran; si trae un `Resultado` final distinto o cambio de `Cuadrilla`, se inserta una alerta en `alertas_discrepancia`.
  - Endpoint atómico e idempotente para Android: `POST /api/trabajos/:id/cierre` (`multipart/form-data` con foto JPEG comprimida + JSON con `client_event_id` UUID, `cerrado_en`, `gps_lat`, `gps_lng`, `indice_consumo`, `indice_ocr_sugerido`, `medidor_detectado`, `numero_sello`, `accion`, `resultado`). Reintentos con el mismo `client_event_id` responden `200 OK` sin duplicar filas ni fotos.
  - Endpoints para `web-oficina`: `GET /api/alertas` (filtrable), `POST /api/alertas/:id/resolver` (`APROBAR_MEDIDOR`, `DESCARTAR`, `MANTENER_TERRENO`, `ACEPTAR_EXCEL`, `REABRIR_TRABAJO`), `GET /api/trabajos/exportar` (`.xlsx`) y `GET /api/evidencias/:periodo/:archivo` protegido por token JWT.
  - Visibilidad en Android: el endpoint de listado de trabajos entrega tanto los trabajos asignados al `Trabajador` (o sin trabajador en su `Cuadrilla`, expuestos como **"Mi Ruta"**) como los de compañeros de la misma `Cuadrilla` (expuestos como **"Apoyo a Cuadrilla"**); al cerrar, `trabajador_id` registra al ejecutor real.
- **Almacenamiento de fotografías**:
  - El backend almacena las fotos JPEG recibidas en disco local bajo un directorio configurable por variable de entorno (`UPLOADS_DIR`, organizado por periodo `YYYYMM/`) y guarda la ruta relativa en `lecturas_ocr.foto_url`.
- **Arquitectura Android (Offline-First + OCR)**:
  - Integrar **CameraX** + **Google ML Kit Text Recognition v2 (bundled)** en el APK para reconocimiento 100% offline de dígitos enteros, con UI human-in-the-loop validada en el prototipo HTML de Android.
  - Capturar ubicación real mediante `FusedLocationProviderClient` y agregar permisos `CAMERA`, `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION`.
  - Persistir cierres pendientes en **Room** (ocultando el trabajo de la lista pendiente local de inmediato) y despachar con **WorkManager** hacia `POST /api/trabajos/:id/cierre`; comprimir la foto localmente antes de encolar y eliminar el archivo local tras recibir confirmación `200 OK` del servidor.
- **Flujo de discrepancias y exportación en `web-oficina`**:
  - Integrar pestaña/filtro **"Alertas pendientes"** con badge contador en la vista de `Trabajos` y botón **"Exportar Novedades (.xlsx)"**.
  - Panel lateral/modal de revisión con foto de evidencia (ampliable), lectura OCR, coordenadas/hora de terreno y tabla comparativa **Excel vs. Terreno** con acciones de catastro y de resolución de conflicto/reapertura, dejando traza en `Historial de Cambios`.

## Testing Decisions

- **Qué hace un buen test en esta feature**: Verificar comportamiento externo y reglas de negocio en los bordes más altos del sistema (respuestas HTTP de la API, transiciones de estado en base de datos, reglas de clasificación de Excel, encolado/idempotencia offline en Android y estados UI de revisión en `web-oficina`), evitando acoplarse a detalles internos de implementación o librerías de terceros.
- **Seams de prueba propuestos (mínimos y de mayor nivel)**:
  1. **Backend — Seam HTTP + Servicio de Importación**:
     - Probar la capa de rutas/controladores Express (cierre idempotente por `client_event_id`, protección de `origen_cierre = ANDROID` durante `Importación`, creación y resolución de `alertas_discrepancia`, y exportación `.xlsx`) junto con las reglas de mapeo de `Lectura` en el servicio de Excel. *(Nota: el backend no cuenta aún con suite automatizada previa; se sugiere usar el runner nativo `node --test` + peticiones HTTP contra la app Express con base de datos de prueba o pool simulado).*
  2. **Android — Seam ViewModel + Repositorio/Worker de Sincronización**:
     - Probar con JUnit los ViewModels y la cola offline (separación "Mi Ruta" vs. "Apoyo a Cuadrilla", validación de campos obligatorios por `Tipo de Trabajo`, encolado local, ocultamiento inmediato en lista pendiente y limpieza tras `200 OK`) simulando la fuente de red y el resultado OCR sin depender de cámara física ni red real.
     - *Prior art*: configuración JUnit y Compose UI tests existente en el módulo `app` de Android.
  3. **`web-oficina` — Seam de Componente/Servicio de `Trabajos`**:
     - Probar el filtrado de la pestaña "Alertas pendientes", la apertura del panel comparativo, el despacho de acciones de resolución y la invocación de exportación `.xlsx` usando los specs de Angular (`*.spec.ts`) con servicios HTTP mockeados.
     - *Prior art*: `trabajos.spec.ts` e `importacion.spec.ts` existentes en `web-oficina`.

## Out of Scope

- **OCR automático del Número de Serie del Medidor**: La validación de placa/serie del medidor se resuelve con confirmación o edición manual rápida del `Trabajador` en pantalla, no mediante reconocimiento óptico de la serie.
- **Almacenamiento de objetos en la nube (S3 / GCS / R2)**: Se pospone para una etapa posterior; la ruta relativa en `foto_url` permite migrar en el futuro sin cambiar el modelo lógico.

## Further Notes

- Documentos de origen que consolidan esta especificación: mapa en `.scratch/ocr-valor-sistema/map.md` y tickets resueltos `01` a `04` en `.scratch/ocr-valor-sistema/issues/`.
- Prototipo de flujo OCR en Android validado previamente en `Android/ProyectoGas/PROTOTYPE_OCR_FLOW.html`.
