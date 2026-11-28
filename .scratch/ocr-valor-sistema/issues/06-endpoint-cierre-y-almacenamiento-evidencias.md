# 06: Endpoint atómico de cierre en terreno y almacenamiento de evidencias

**What to build:** Exponer en el backend el flujo completo de cierre desde terreno con recepción atómica de fotografía y lectura OCR, almacenamiento local seguro de evidencias, detección automática de discrepancias de `Medidor` y listado de trabajos con visibilidad de `Cuadrilla` para Android.

**Blocked by:** 05

**Status:** resolved

- [ ] El endpoint `POST /api/trabajos/:id/cierre` acepta `multipart/form-data` con foto JPEG comprimida y datos del cierre (`client_event_id`, `cerrado_en`, `gps_lat`, `gps_lng`, `indice_consumo`, `indice_ocr_sugerido`, `medidor_detectado`, `numero_sello`, `accion`, `resultado`).
- [ ] El cierre es idempotente por `client_event_id`: reintentos con el mismo identificador devuelven `200 OK` sin duplicar registros en `lecturas_ocr` ni archivos de imagen.
- [ ] La foto se guarda en disco local bajo el directorio configurado por entorno (`UPLOADS_DIR`, organizado por periodo) y se sirve únicamente mediante endpoint autenticado por JWT.
- [ ] Si `medidor_detectado` difiere del `Medidor` registrado o completa un `Medidor` vacío, se crea automáticamente una alerta `MEDIDOR_DISCREPANTE` o `MEDIDOR_NUEVO` en `alertas_discrepancia` sin perder el valor original hasta su aprobación.
- [ ] El listado de trabajos para `Trabajador` devuelve tanto los trabajos propios o sin asignar de su `Cuadrilla` como los de compañeros de la misma `Cuadrilla` para distinguir "Mi Ruta" de "Apoyo a Cuadrilla", y al cerrar registra el `trabajador_id` real del ejecutor.
- [ ] Las pruebas HTTP (`node --test`) cubren el cierre exitoso, la idempotencia ante reintentos, el rechazo sin foto/GPS y la creación de alertas de `Medidor`.
