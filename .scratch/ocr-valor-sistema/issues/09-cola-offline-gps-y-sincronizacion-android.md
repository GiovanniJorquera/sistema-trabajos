# 09: Cola offline-first (Room + WorkManager), GPS real y sincronización en Android

**What to build:** Dotar a la aplicación Android de persistencia local offline-first para encolar cierres con fotografía comprimida y coordenadas GPS reales cuando no hay señal, ocultarlos de la lista pendiente local de inmediato y sincronizarlos automáticamente con limpieza local tras la confirmación del servidor.

**Blocked by:** 06, 08

**Status:** resolved

- [ ] Al confirmar un cierre en Android, se capturan coordenadas GPS reales (`FusedLocationProviderClient`), la hora real de terreno (`cerrado_en`) y un `client_event_id` UUID único, comprimiendo la fotografía JPEG localmente.
- [ ] El cierre y la ruta de su foto local se guardan en **Room**, ocultando el `Trabajo` inmediatamente de la lista pendiente en pantalla incluso sin conexión a internet.
- [ ] **WorkManager** despacha la cola pendiente hacia `POST /api/trabajos/:id/cierre` al recuperar conectividad, manejando reintentos seguros sin duplicación gracias a `client_event_id`.
- [ ] Una vez que el servidor responde `200 OK`, se marca el registro local como sincronizado y se elimina el archivo de fotografía local del dispositivo.
- [ ] Las pruebas JUnit validan el encolado offline, el ocultamiento inmediato del `Trabajo` pendiente, la conservación de `cerrado_en` y la eliminación de la foto local únicamente tras `200 OK`.
