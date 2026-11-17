# Arquitectura Offline-First y Sincronización en Lote en Android

Type: task
Status: resolved
Blocked by: 02, 06

## Goal

Implementar en la aplicación Android (`Android/ProyectoGas`):
1. Capa de persistencia local con Room DB para almacenar los trabajos asignados y la cola de resultados pendientes de sincronización.
2. `WorkManager` para sincronización en background periódica (cada 15 minutos) y reactiva al detectar conectividad de red.
3. Compresión local de fotografías de terreno (~300-500 KB) previo al encolado de evidencias.
4. UI en Jetpack Compose para registrar el resultado (`COMPLETADO` con medidor/sello, o `FALLIDO` con motivo de catálogo).

## Resolution

- **Persistencia Local Room DB (`AppDatabase`):**
  - Creadas las entidades `TrabajoEntity`, `ResultadoSyncEntity` (cola de resultados), `MotivoFalloEntity` (catálogo canónico offline) y `EvidenciaSyncEntity` (cola de fotografías).
  - Creados los DAOs correspondientes: `TrabajoDao`, `ResultadoSyncDao`, `MotivoFalloDao` y `EvidenciaSyncDao` con soporte de Flows reactivos.
- **Worker de Sincronización (`SyncTrabajosWorker`):**
  - Implementado `CoroutineWorker` con despacho periódico cada 15 minutos sujeto a red (`NetworkType.CONNECTED`) y disparador inmediato reactivo tras guardar resoluciones.
  - Sincroniza en lote (`POST /api/trabajos/sincronizar-batch`) y sube evidencias en segundo plano desacoplado (`POST /api/trabajos/:id/evidencias`).
- **Compresión Local de Fotografías (`ImageCompressor`):**
  - Utilidad que decodifica, redimensiona (máximo 1280px) y comprime dinámicamente imágenes JPEG para acotarlas al rango óptimo de ~300-500 KB antes de ser encoladas.
- **Repositorio Offline-First (`TrabajosRepository`):**
  - Coordina descarga remota (`getMisAsignaciones` y `getMotivosFallo`), actualización de caché en Room, lectura local transparente sin internet y registro inmediato de resoluciones con encolado.
- **Interfaz Interactiva Jetpack Compose (`TrabajoDetailScreen` y `TrabajoDetailViewModel`):**
  - Pantalla con selector segmentado (`COMPLETADO` vs `FALLIDO`).
  - Validación dinámica: medidor/sello para completados; catálogo contractual con dropdown para fallidos y validación de fotografía obligatoria según el motivo (ADR 0003).
  - Badge de estado offline con feedback inmediato para el técnico.
