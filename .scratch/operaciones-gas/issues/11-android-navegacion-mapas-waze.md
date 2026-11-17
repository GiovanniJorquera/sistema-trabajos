# Acción Rápida de Navegación a Domicilio con Maps y Waze

Type: task
Status: resolved
Blocked by: 07

## Question / Goal

¿Cómo permitir al técnico abrir la ruta de navegación hacia el domicilio del cliente con un solo toque desde la app?

1. Agregar botón de acción rápida "Cómo llegar" (con icono de navegación) en `TrabajoDetailScreen.kt` y en cada item de `TrabajosListScreen.kt`.
2. Lanzar un Intent `ACTION_VIEW` con URI `geo:0,0?q=URLEncoder.encode("$direccion, $localidad", "UTF-8")`.
3. Manejar el fallback si no hay aplicación de mapas instalada o si el dispositivo ofrece selector entre Google Maps y Waze.

## Answer

- **Módulo de Navegación del Sistema (`NavigationHelper.kt`):** Implementada utilidad desacoplada para despachar intents `ACTION_VIEW` con esquema `geo:0,0?q=...` priorizando coordenadas lat/lng si están disponibles, o dirección y localidad formateadas (`$direccion, $localidad, Chile`), con fallback transparente a navegador web (`google.com/maps/search`) ante la ausencia de apps dedicadas.
- **Acción Rápida en Ficha Detallada (`TrabajoDetailScreen.kt`):** Integrado botón `🧭 Cómo llegar` junto a la dirección y comuna del cliente para iniciar la ruta en 1 toque.
- **Acceso Directo desde Listado (`TrabajosListScreen.kt`):** Agregado icono de navegación `🧭` en cada tarjeta de orden asignada, permitiendo al conductor de la cuadrilla orientarse rápidamente entre paradas sin entrar a cada detalle.
