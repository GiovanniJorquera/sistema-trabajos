# Captura Automática de Geolocalización GPS al Resolver

Type: task
Status: resolved
Blocked by: 07

## Question / Goal

¿Cómo capturar y adjuntar automáticamente las coordenadas geográficas de terreno al resolver un trabajo sin fricción para el técnico?

1. Declarar permisos `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION` en `AndroidManifest.xml` con verificación de permisos en tiempo de ejecución en Compose.
2. Integrar `FusedLocationProviderClient` de Google Play Services para obtener la última ubicación conocida o solicitar un fix de alta precisión antes del guardado.
3. Vincular `latitud` y `longitud` en `ResultadoSyncEntity` y `EvidenciaSyncEntity` al momento de presionar "Guardar y Encolar Resolución".
4. Asegurar que las coordenadas viajen en el payload del lote hacia `POST /api/trabajos/sincronizar-batch` y `POST /api/trabajos/:id/evidencias`.
5. Si el GPS está desactivado, advertir al técnico mediante snackbar/diálogo permitiendo activar la ubicación en ajustes.

## Answer

- **Permisos de Manifiesto (`AndroidManifest.xml`):** Incorporados los permisos de sistema `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION`.
- **Módulo de Ubicación (`LocationHelper.kt`):** Implementada utilidad de localización con comprobación de estado de hardware (`isGpsHabilitado`), permisos y obtención de coordenadas de alta precisión con timeout reactivo de 4 segundos y fallback a la última posición conocida reciente.
- **Flujo en Segundo Plano (`TrabajoDetailViewModel.kt`):**
  - Creados los StateFlows `coordenadasCapturadas` y `gpsAdvertencia`.
  - En `guardarResolucion(context)`, se consulta la ubicación real del técnico en vivo y se inyecta en `latitud` y `longitud` para persistir en `ResultadoSyncEntity` y `EvidenciaSyncEntity`.
  - Se mantiene fallback a las coordenadas de la orden (`coordenadaY`/`coordenadaX`) si el GPS no logra fijar a tiempo.
- **UI Reactiva y Solicitud de Permisos (`TrabajoDetailScreen.kt`):**
  - Solicitud de permisos en runtime con `ActivityResultContracts.RequestMultiplePermissions()`.
  - Chip visual de estado GPS que confirma coordenadas en verde (`📍 GPS listo (-33.xxxx, -70.xxxx)`) o advierte con botón de reintento si el GPS está apagado.
