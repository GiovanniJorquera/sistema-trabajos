# Captura Directa de Evidencias con Cámara en Android

Type: task
Status: resolved
Blocked by: 07

## Question / Goal

¿Cómo asegurar que las evidencias fotográficas de terreno sean capturadas en tiempo real y no seleccionadas desde la galería del dispositivo?

1. Declarar `android.permission.CAMERA` y `android.hardware.camera` en `AndroidManifest.xml`.
2. Configurar `FileProvider` en `res/xml/file_paths.xml` para generar URIs seguras en el almacenamiento privado de la app (`cacheDir` / `filesDir`).
3. Reemplazar `ActivityResultContracts.GetContent()` por `ActivityResultContracts.TakePicture()` en `TrabajoDetailScreen.kt`.
4. Manejar el flujo de captura en `TrabajoDetailViewModel.kt`, enviando el archivo temporal resultante a `ImageCompressor` y encolándolo en `EvidenciaSyncDao` con tipo de evidencia (`MEDIDOR`, `SELLO`, `IMPEDIMENTO`).

## Answer

- **Configuración de FileProvider (`res/xml/file_paths.xml`):** Creada la ruta de almacenamiento privado en caché para generar URIs seguras con la autoridad `${applicationId}.fileprovider`.
- **Permisos y Manifiesto (`AndroidManifest.xml`):** Declarado `android.permission.CAMERA`, la feature `android.hardware.camera` (no obligatoria) y registrado el `FileProvider` con `grantUriPermissions="true"`.
- **Generador de Archivos y URIs Seguras (`CameraUtils.kt`):** Implementada la utilidad `CameraUtils.crearUriTemporalCaptura(context)` que genera archivos JPEG temporales con timestamp en el directorio privado de caché de la app.
- **Captura in situ y Permisos en Runtime (`TrabajoDetailScreen.kt`):**
  - Implementado `ActivityResultContracts.TakePicture()` junto a `ActivityResultContracts.RequestPermission()`.
  - Reemplazado el selector de galería por un botón directo de captura con cámara en vivo para cumplir con las normas antifraude de la distribuidora.
  - Implementada vista previa en tiempo real de la fotografía tomada utilizando `Image(bitmap = previewBitmap.asImageBitmap())` con opciones para volver a disparar o descartar la foto.
- **Pipeline de Compresión y Encolado:** Al guardar la orden, la URI temporal capturada se procesa a través de `ImageCompressor.comprimirImagen` (acotada a ~300-500 KB) y se encola en `EvidenciaSyncEntity` para su subida en background mediante `SyncTrabajosWorker`.
