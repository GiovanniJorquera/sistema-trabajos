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
