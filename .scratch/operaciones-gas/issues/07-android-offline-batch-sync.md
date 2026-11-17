# Arquitectura Offline-First y Sincronización en Lote en Android

Type: task
Status: open
Blocked by: 02, 06

## Goal

Implementar en la aplicación Android (`Android/ProyectoGas`):
1. Capa de persistencia local con Room DB para almacenar los trabajos asignados y la cola de resultados pendientes de sincronización.
2. `WorkManager` para sincronización en background periódica (cada 15 minutos) y reactiva al detectar conectividad de red.
3. Compresión local de fotografías de terreno (~300-500 KB) previo al encolado de evidencias.
4. UI en Jetpack Compose para registrar el resultado (`COMPLETADO` con medidor/sello, o `FALLIDO` con motivo de catálogo).

## Avance de implementación

Implementados en Android: DTOs y Retrofit para los tres endpoints, caché Room separada por usuario, catálogo filtrado por ámbito, cola persistente con WorkManager y conexión disponible, reintentos de red/servidor, formulario Compose de cierre y captura de fecha/hora/GPS. El cierre se guarda localmente antes de encolarse; el Worker marca solo los IDs confirmados por el backend.

Verificación local: `:app:testDebugUnitTest :app:assembleDebug` aprobados.

## Pendiente para cerrar el issue

- No se implementó la captura/compresión de fotografías ni su carga; depende del endpoint multipart de evidencias aún diferido en el Issue 06.
- El objetivo original de ejecución periódica cada 15 minutos no se añadió; el alcance solicitado en esta iteración encola el Worker al guardar y deja que WorkManager lo ejecute al volver la conectividad.
- Falta validar en dispositivo y contra el backend desplegado.
