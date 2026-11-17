# Research: Modelos de Reconocimiento de Números (OCR) para Medidores y Sellos de Gas

Type: research
Status: resolved
Blocked by: 

## Question

¿Cuáles son las mejores opciones tecnológicas y arquitecturas de modelos de visión y OCR para reconocer de manera confiable números mecánicos/digitales de medidores de gas y sellos de seguridad tanto en el dispositivo Android (on-device offline) como en el backend (auditoría IA), considerando condiciones de baja luz, dígitos con suciedad y sellos plásticos/metálicos?

## Answer

Se ha completado la investigación técnica exhaustiva documentada en [`docs/research/ocr-reconocimiento-medidores-sellos.md`](file:///c:/Users/domingo%20munoz/Downloads/sistema%20trabajos/sistema-trabajos/docs/research/ocr-reconocimiento-medidores-sellos.md).

### Conclusiones Principales

1. **Android On-Device (100% Offline):**
   - **Librería recomendada:** `com.google.mlkit:text-recognition:16.0.1` (modelo Bundled, ~7.2 MB al APK). Evita dependencias de Google Play Services y garantiza operatividad inmediata en zonas sin cobertura o dispositivos industriales sin GMS.
   - **Pipeline de Cámara:** CameraX `ImageAnalysis` configurado en `STRATEGY_KEEP_ONLY_LATEST`, resolución 720p/1080p, con throttling a 3-5 FPS (evaluación cada 250 ms) para proteger la batería y evitar sobrecalentamiento.
   - **Filtrado y RegEx:** Retícula delimitadora (ROI central) combinada con expresiones regulares específicas para números de medidor (5 a 8 dígitos excluyendo decimales rojos) y sellos alfanuméricos (`\b([A-Z]{1,2}-?\d{4,8})\b`).

2. **Backend (Auditoría IA):**
   - **Modelo recomendado:** Gemini Multimodal Flash con `responseSchema` estructurado en `@google/genai`.
   - **Ventajas críticas:** Resuelve exitosamente sellos en bajo relieve monocromático y códigos grabados con láser (donde OCR clásico falla), maneja reflejos y empañamiento en visores de policarbonato, e interpreta números de odómetro a medio girar (*split digits*), a un costo de ~$0.00013 USD por imagen (~$4-$5 USD mensuales para 30,000 imágenes).

3. **Arquitectura y Fallback:**
   - Asistencia en tiempo real en la UI móvil: el técnico puede confirmar o corregir el valor detectado.
   - El resultado operativo viaja de inmediato en el batch (`POST /api/trabajos/sincronizar-batch`).
   - La foto se procesa asíncronamente en backend (`POST /api/trabajos/:id/evidencias`). Si la confianza es $\ge 0.8$, se aprueba automáticamente; si hay inconsistencia, se escala a la bandeja de auditoría humana en la web de oficina.
