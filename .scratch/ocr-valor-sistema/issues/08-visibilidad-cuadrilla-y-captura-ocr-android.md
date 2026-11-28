# 08: Visibilidad "Mi Ruta" vs. "Apoyo a Cuadrilla" y captura OCR en Android

**What to build:** Actualizar la aplicación Android para organizar los trabajos en "Mi Ruta" y "Apoyo a Cuadrilla" e implementar el flujo de captura fotográfica y reconocimiento OCR on-device del Índice de Consumo junto a la validación manual de `Medidor`, `Acción` y `Número de Sello`.

**Blocked by:** 06

**Status:** resolved

- [ ] El listado de trabajos en Android separa visualmente **"Mi Ruta"** (asignados al `Trabajador` o de su `Cuadrilla` sin trabajador) y **"Apoyo a Cuadrilla"** (de compañeros de la misma `Cuadrilla`).
- [ ] La app solicita permisos de cámara y ubicación e integra **CameraX + ML Kit Text Recognition v2 (bundled)** para leer dígitos enteros 100% offline y prellenar el campo editable de **Índice de Consumo** junto a la vista previa de la foto.
- [ ] El formulario de cierre exige foto, validación o corrección manual de `Medidor` (indicando discrepancia si difiere o faltaba) y selector de `Acción` canónica para `Lectura` (`LECTURA EFECTIVA` y causales de falla), más `Número de Sello` opcional cuando el `Tipo de Trabajo` es `Corte`.
- [ ] Las pruebas JUnit de ViewModel verifican la separación de listas por `Trabajador`/`Cuadrilla`, el prellenado editable de OCR y las validaciones obligatorias por `Tipo de Trabajo`.
