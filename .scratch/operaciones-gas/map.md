# Mapa Wayfinder: Plataforma de Operaciones de Gas en Terreno

## Destination

Plataforma FSM (Field Service Management) para operaciones de gas (cortes y reposiciones) que permite a la oficina configurar cuadrillas con sus respectivos Jefes/Líderes de cuadrilla, importar la planilla diaria de la distribuidora, asignar y despachar trabajos a cuadrillas con visibilidad de su líder, monitorear la ejecución en tiempo real mediante la pantalla Apple HIG, y consolidar la rendición con evidencias para la exportación de cierre a la empresa mandante.

## Notes

- **Dominio:** Servicios técnicos en terreno de gas domiciliario/comercial (Contratista ↔ Distribuidora).
- **Entidades clave:**
  - `Cuadrilla`: Unidad operativa móvil con un `lider_id` (Jefe de Cuadrilla) y trabajadores asociados.
  - `Trabajador`: Técnico de terreno asignado a una cuadrilla.
  - `Trabajo`: Orden operativa identificada estrictamente por `tipo + aviso`, asignada a una Cuadrilla.
- **Reglas fijas:** 4 prioridades de resolución (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`).
- **Arquitectura:**
  - Backend: Node.js Express + MySQL (`mysql2`).
  - Web Oficina: Angular 22 standalone con diseño Apple HIG.
  - Móvil: Android Studio (Kotlin / Jetpack Compose).

## Decisions so far

<!-- El índice de decisiones cerradas: una línea por ticket resuelto con enlace -->

- [Gestión de Cuadrillas con Jefe de Cuadrilla (Líder) y Miembros](issues/05-cuadrillas-lider-gestion.md): Implementada la relación de Jefe de Cuadrilla (`cuadrillas.lider_id`), endpoints CRUD de asignación de miembros/líder y visualización destacada en la tabla e inspector lateral.
- [Asignación y Despacho de Trabajos en Web Oficina](issues/01-asignacion-despacho-ui.md): Prototipo interactivo con selector directo individual en el Inspector Lateral y 3 variantes estructurales de despacho masivo (Floating Action Dock, Inspector Lateral Masivo y Command Bar Superior) con endpoints de asignación y métricas de carga en backend.
- [Contrato de API para Sincronización Móvil Android](issues/02-contrato-api-sync-movil.md): Definido el contrato offline-first con consulta por Cuadrilla (`GET /api/trabajos/mis-asignaciones`), reporte en batch (`POST /api/trabajos/sincronizar-batch`), y desacoplamiento de subida de evidencias fotográficas con asistencia de OCR y Auditoría IA (ADR 0002).
- [Catálogo de Motivos de Trabajos Fallidos y Normalización](issues/03-motivos-fallidos-catalogo.md): Definido el catálogo relacional canónico de 10 causales contractuales, segregación por tipo de trabajo (CORTE vs REPOSICIÓN), persistencia offline en Room, evidencia fotográfica y GPS obligatorias, homologación de sinónimos en importación Excel y reapertura auditada en oficina ([ADR 0003](../../docs/adr/0003-catalogo-motivos-trabajos-fallidos.md)).
- [Formato y Generación de Planilla Excel de Cierre Diario](issues/04-exportacion-planilla-cierre.md): Implementada la exportación oficial en 19 columnas contractuales, endpoint `GET /api/trabajos/exportar-cierre`, migración 008 (`motivos_fallo` y campos de cierre) y Modal Sheet Apple HIG con fusión de resumen Bento, Analytics de efectividad y muestras de fallidos.
- [Modelos de Reconocimiento de Números (OCR) para Medidores y Sellos](issues/08-research-ocr-medidores-sellos.md): Investigación completada prescribiendo Google ML Kit Bundled offline para Android y Gemini Multimodal Flash con salida estructurada en backend para la Auditoría IA ([documento de research](file:///c:/Users/domingo%20munoz/Downloads/sistema%20trabajos/sistema-trabajos/docs/research/ocr-reconocimiento-medidores-sellos.md)).
- [Implementación de Endpoints Backend para Sincronización Móvil](issues/06-backend-endpoints-sync-movil.md): Implementados y testeados los endpoints `GET /api/trabajos/mis-asignaciones`, `POST /api/trabajos/sincronizar-batch`, `POST /api/trabajos/:id/evidencias` y `GET /api/catalogos/motivos-fallo`, con migración 009 de tabla `evidencias`, auditoría inmutable e idempotencia.
- [Arquitectura Offline-First y Sincronización en Lote en Android](issues/07-android-offline-batch-sync.md): Implementada persistencia local con Room DB, colas de resultados y evidencias, compresión local de imágenes (~300-500 KB), `SyncTrabajosWorker` con WorkManager (periódico cada 15 min y reactivo) y pantalla interactiva Jetpack Compose con validación de catálogo contractual.
- [Captura Directa de Evidencias con Cámara en Android](issues/09-android-camera-captura-evidencia.md): Implementada la captura fotográfica in situ con `FileProvider` y `TakePicture()` de Compose, eliminando selector de galería, con vista previa y compresión automática para la cola offline.
- [Captura Automática de Geolocalización GPS al Resolver](issues/10-android-gps-geolocalizacion-resolucion.md): Integrada utilidad reactiva de localización (`LocationHelper`) con permisos en tiempo de ejecución, captura de coordenadas reales en terreno y vinculación directa a la cola de resultados y evidencias batch.
- [Acción Rápida de Navegación a Domicilio con Maps y Waze](issues/11-android-navegacion-mapas-waze.md): Agregado despachador de navegación nativa `NavigationHelper` con esquema `geo:0,0?q=...` y botones de acceso directo tanto en la ficha del trabajo como en el listado de cuadrilla.
- [Asistencia OCR con Google ML Kit para Lectura de Medidores y Sellos](issues/12-android-ocr-mlkit-medidor-sello.md): Implementada visión on-device 100% offline con Google ML Kit Bundled (`MeterOcrExtractor`), pre-llenado automático de lecturas/sellos y chips interactivos de confirmación en Jetpack Compose.

## Not yet specified

- **Almacenamiento de Evidencias Fotográficas en Nube:** Estrategia técnica de migración del almacenamiento local en disco (`backend/uploads/evidencias/`) hacia S3 / Cloudflare R2 a medida que aumente el volumen diario de fotos.
- **Geocodificación Automática de Direcciones:** Transformación de direcciones textuales del Excel en coordenadas lat/lng automáticas cuando la planilla no incluye coordenadas X/Y.
- **Liquidación de Pagos a Cuadrillas:** Reglas de tarifas y cálculo de compensación por corte/reposición completado para pago quincenal/mensual a técnicos.

## Out of scope

- **Plantillas Dinámicas de Importación de Excel:** Se descarta en esta iteración la creación/edición de plantillas configurables de Excel; se utiliza el formato estandarizado ya probado por el importador.
- **Gestión Avanzada de Usuarios (RBAC/Perfiles Complejos):** Se descarta para el MVP el reseteo de claves o permisos granulares complejos; la prioridad operativa es la gestión de Cuadrillas y Trabajadores de Terreno.
- **Optimización de Rutas por IA:** Las cuadrillas conocen su comuna y ordenan su recorrido en el móvil; no se implementará motor algorítmico de rutas en esta etapa.
- **Facturación Electrónica B2C:** El cobro es una relación B2B con la distribuidora de gas, no hacia clientes residenciales.
