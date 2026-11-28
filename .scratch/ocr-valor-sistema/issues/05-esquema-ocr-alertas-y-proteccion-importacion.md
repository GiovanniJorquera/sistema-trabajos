# 05: Esquema OCR/Alertas, reglas de Lectura y protección de Importación

**What to build:** Extender el esquema MySQL con los campos de cierre en terreno y las tablas para lecturas OCR y alertas de discrepancia, unificar la clasificación de `Lectura` en la `Importación` de planillas y proteger cualquier `Trabajo` cerrado desde Android frente a sobreescrituras posteriores de Excel.

**Blocked by:** None (can start immediately)

**Status:** resolved

- [ ] La tabla de trabajos incorpora `origen_cierre` (`EXCEL`, `ANDROID`, `OFICINA`), `cerrado_en` y `numero_sello`.
- [ ] Existen las tablas `lecturas_ocr` (con `client_event_id` único para idempotencia) y `alertas_discrepancia` (con tipos de discrepancia de `Medidor` y conflictos de `Resultado` o `Cuadrilla`).
- [ ] La `Importación` de `Lectura` utiliza estrictamente los valores canónicos de `Resultado` (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`), mapea el catálogo de `Acción` (`LECTURA EFECTIVA` y causales de falla), almacena `Clave Obs.` como nota sin alterar `Resultado`, deriva `cuadrilla_id` desde el `Trabajador` y construye `Aviso` por periodo (`idServicio-YYYYMM`) cuando no exista folio.
- [ ] Al reimportar un Excel sobre un `Trabajo` con `origen_cierre = ANDROID`, se preservan sus datos de cierre en terreno; los estados intermedios (`PENDIENTE` / `EN RUTA`) se ignoran y un `Resultado` final distinto o cambio de `Cuadrilla` genera una alerta en `alertas_discrepancia`.
- [ ] Las pruebas automatizadas (`node --test`) verifican el mapeo de `Lectura`, la clave por periodo y la protección de `origen_cierre = ANDROID` en reimportaciones.
