# Mapa: OCR de Índice de Consumo y Cierre en Terreno

## Destination

Especificación técnica y plan de trabajo completos (Android → Backend → Web-Oficina) para que el OCR de **Índice de Consumo** en Android capture lecturas transversales, enriquezca el catastro, detecte discrepancias y permita el cierre offline-first de trabajos desde terreno, listo para pasar a `/to-spec` y `/to-tickets`.

## Notes

- **Tracker**: Local Markdown (`.scratch/ocr-valor-sistema/`).
- **Glosario**: Consultar siempre [GLOSSARY.md](../../GLOSSARY.md) para mantener la terminología canónica (`Trabajo`, `Aviso`, `Cuenta Contrato`, `Medidor`, `Cuadrilla`, `Trabajador`, `Resultado`, `Acción`).
- **Skills a consultar**: `grilling`, `domain-modeling`, `research`.
- **Prototipo validado**: [PROTOTYPE_OCR_FLOW.html](../../Android/ProyectoGas/PROTOTYPE_OCR_FLOW.html).

## Decisions so far

- **Prioridad y Origen de Cierre (Q1)**: Todo cierre ejecutado desde terreno registra `origen_cierre = ANDROID` y queda protegido frente a reimportaciones de Excel con estados intermedios (`PENDIENTE`/`EN RUTA`). Si un Excel posterior trae un resultado administrativo distinto o cambio de cuadrilla, no se sobreescribe; se levanta una alerta en `web-oficina`. La lectura OCR y la foto viven en estructuras propias que el importador nunca pisa.
- **Alcance OCR, Catastro y Cierre (Q2)**: El OCR se enfoca 100% en el **Índice de Consumo** en un campo editable (human-in-the-loop) junto a la foto adjunta. Se capturan obligatoriamente GPS real, foto y validación/corrección de `Medidor` (discrepancia manual si difiere o faltaba), más `Número de Sello` opcional en `Corte`. Validado en [PROTOTYPE_OCR_FLOW.html](../../Android/ProyectoGas/PROTOTYPE_OCR_FLOW.html).
- **Operación Offline (Q3)**: Android encola cierres y fotos comprimidas localmente cuando no hay señal, ocultando el trabajo de la lista pendiente local y usando la hora real de terreno (`cerrado_en`). La sincronización tardía respeta exactamente las reglas de prioridad de Q1.
- **Visibilidad Cuadrilla vs. Trabajador (Q4)**: Al importar `LECTURA`, se deriva `cuadrilla_id` desde `trabajadores.cuadrilla_id`. Android separa **"Mi Ruta"** (asignados al `trabajador_id` + trabajos de la cuadrilla sin trabajador) de **"Apoyo a Cuadrilla"** (de compañeros de la misma cuadrilla). Al cerrar, el ejecutor real queda registrado como `trabajador_id`.
- [Reglas de clasificación y acciones de terreno para Lectura](issues/01-reglas-clasificacion-lectura.md): `LECTURA` adopta `COMPLETADO`/`FALLIDO`/`PENDIENTE`/`POR_REVISAR` (sin `"EXITOSO"`), catálogo de acciones de terreno (`LECTURA EFECTIVA` y causales de falla), `Clave Obs.` como nota y clave por periodo (`idServicio-YYYYMM` o folio) para evitar colisiones mensuales.
- [Flujo de resolución de discrepancias y alertas en web-oficina](issues/02-flujo-discrepancias-web-oficina.md): Pestaña de alertas en `Trabajos` con panel comparativo (foto + OCR + Excel vs. Terreno); acciones de catastro (`Aprobar actualización` / `Descartar`), acciones de conflicto (`Mantener Terreno` / `Aceptar Excel` / `Reabrir para reintento`) y exportación `.xlsx` de novedades y cierres para la empresa mandante.
- [Modelo de datos, API REST y guardas de concurrencia](issues/03-modelo-datos-y-api-ocr.md): Columnas en `trabajos` (`origen_cierre`, `cerrado_en`, `numero_sello`), tablas `lecturas_ocr` (idempotente por `client_event_id`) y `alertas_discrepancia`; protección `IF(origen_cierre = 'ANDROID', ...)` en `import.routes.js`; endpoint atómico `POST /api/trabajos/:id/cierre` (`multipart/form-data`) y rutas `/api/alertas` + `/api/trabajos/exportar`.
- [Investigación técnica: Librería OCR en Android y almacenamiento de fotos](issues/04-estrategia-ocr-y-almacenamiento-fotos.md): Android (Compose/Retrofit, `minSdk 26`) incorpora CameraX + ML Kit Text Recognition v2 bundled (100% offline) + Room/WorkManager + FusedLocationProvider; Backend (Express 5 + Multer) almacena fotos JPEG comprimidas en disco local (`UPLOADS_DIR/YYYYMM/`) servidas bajo endpoint autenticado.

## Not yet specified

- Política de retención y limpieza local de fotografías en Android tras confirmar la sincronización exitosa.

## Out of scope

- **OCR automático del Número de Serie del Medidor** (validación anti-error automatizada leyendo la placa/serie del medidor): la detección de medidor distinto se resuelve con confirmación manual rápida del trabajador en pantalla.
