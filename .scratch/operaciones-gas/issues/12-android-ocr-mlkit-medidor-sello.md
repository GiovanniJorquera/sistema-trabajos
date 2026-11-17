# Asistencia OCR con Google ML Kit para Lectura de Medidores y Sellos

Type: task
Status: resolved
Blocked by: 08, 09

## Question / Goal

¿Cómo automatizar la lectura de los dígitos del medidor y el número de precinto/sello desde la imagen capturada para evitar errores humanos de tipeo en terreno?

1. Agregar dependencia `com.google.mlkit:text-recognition:16.0.1` (modelo offline bundled) en `app/build.gradle.kts`.
2. Crear un extractor `MeterOcrExtractor` que analice la imagen capturada con `TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)`.
3. Aplicar heurísticas de regex sobre los bloques de texto detectados:
   - Medidor: secuencia de 5 a 8 dígitos numéricos.
   - Sello/Precinto: prefijos alfanuméricos comunes o números de 6 a 10 dígitos.
4. Poblar los campos `lecturaMedidor` o `numeroSello` en `TrabajoDetailViewModel` como sugerencia editable para que el técnico valide antes de guardar.

## Answer

- **Dependencia Google ML Kit Bundled (`app/build.gradle.kts`):** Agregada `com.google.mlkit:text-recognition:16.0.1` (modelo offline de visión en latín empaquetado en el APK, garantizando 100% de operatividad sin internet ni descargas en segundo plano).
- **Extractor Inteligente Desacoplado (`MeterOcrExtractor.kt`):** Implementada utilidad en corrutinas que recibe el URI de la imagen, ejecuta la inferencia OCR de Google ML Kit y clasifica los textos detectados mediante expresiones regulares:
  - Odómetro / Lectura de medidor: secuencias numéricas de 5 a 8 dígitos.
  - Sello / Precinto de seguridad: patrones alfanuméricos (`\b([A-Za-z]{1,2}-?\d{4,8})\b`).
- **Pre-llenado Reactivo en ViewModel (`TrabajoDetailViewModel.kt`):** Se analizan automáticamente las imágenes capturadas con la cámara, auto-completando los campos si estaban vacíos y exponiendo el estado `ocrSugerencia` y `ocrProcesando`.
- **UI Asistida con Chips de Sugerencia (`TrabajoDetailScreen.kt`):** Tarjeta visual en Jetpack Compose que muestra indicadores de progreso durante el escaneo y lista chips interactivos (`SuggestionChip`) para asignar o rectificar lecturas y sellos detectados en un solo toque, manteniendo al técnico con control total de edición.
