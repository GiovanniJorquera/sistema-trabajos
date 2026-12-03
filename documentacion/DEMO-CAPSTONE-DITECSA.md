# Demostración Capstone DITECSA

La candidata de presentación está identificada por la etiqueta local `capstone-ditecsa-v1`. Consulta el worktree y el hash antes de preparar el equipo.

```powershell
git worktree list
git show -s --format="%H %s" capstone-ditecsa-v1
```

Usa el árbol de `feature/integracion-diseno-web`. La preparación guarda artefactos, credenciales sintéticas y datos en `.demo-capstone` dentro de ese árbol. Mantén este directorio en un equipo autorizado y fuera de los materiales compartidos.

## Preparar e iniciar

Requisitos del equipo validado: Windows PowerShell, Node 26 y npm, MySQL 26.7, JDK de Android Studio, Android SDK con plataforma 37 y platform-tools, Edge y las dependencias de Gradle en caché. Prepara las dependencias antes de la exposición. Los reinicios de la demo usan los artefactos ya compilados.

```powershell
npm.cmd --prefix backend ci
npm.cmd --prefix web-oficina ci
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Preparar -Perfil presentacion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Iniciar -Perfil presentacion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Comprobar -Perfil presentacion
node backend/tools/verificar-demo-capstone.js presentacion respaldo
```

Si ya están instaladas las dependencias, empieza en `Preparar`. La política de ejecución se aplica al proceso que ejecuta este script. Si MySQL está en otra carpeta, pasa `-MySqlBin` con su directorio `bin`. `Preparar` se puede repetir conservando la cuenta y los datos del perfil. Para ensayar desde cero, usa otro perfil como `ensayo-02` después de detener el perfil que ocupa los puertos.

| Recurso | Ubicación |
|---|---|
| Oficina | `http://127.0.0.1:4200/login` |
| Salud de API y MySQL | `http://127.0.0.1:4200/api/health` y `/api/health/db` |
| MySQL de demo | `127.0.0.1:43372`, directorio de datos dentro del perfil |
| APK de demo | `.demo-capstone/compilaciones/sistema-trabajos-capstone.apk` |
| Commit, URL y SHA-256 del APK | `.demo-capstone/compilaciones/manifest.json` |
| Planilla de Lectura y patrón para cámara | `.demo-capstone/presentacion/artefactos/lecturas-ditecsa-demo.xlsx` y `medidor-sintetico.jpg` |
| Credenciales privadas | `.demo-capstone/presentacion/config.privado.json`, propiedad `cuentas` |

Usa `demo.admin` en Oficina y `demo.terreno` en Android. `demo.terreno2` pertenece a Sur Demo y permite verificar aislamiento. `demo.oficina` y `demo.contador` están disponibles para comprobar permisos. Consulta las claves antes de proyectar la pantalla. El perfil genera credenciales aleatorias y el servidor verifica puerto, directorio de datos e interfaz de MySQL antes de inicializar o detenerlo.

El comando `respaldo` del verificador crea una Alerta de Medidor en `D-LECT-RESPALDO` a través de la API, con un JPEG marcado como patrón sintético. Se puede ejecutar de nuevo sin duplicar el Cierre. Este Trabajo queda disponible para la contingencia de Oficina. `D-LECT-DESPACHO` queda libre para el recorrido en vivo.

## Android en emulador o teléfono de pruebas

El APK Capstone es debug, usa el paquete independiente `cl.sistematrabajos.app.capstone` y apunta a `http://127.0.0.1:4200/` mediante USB o ADB del emulador. El modo de datos simulados del debug normal está deshabilitado en este APK. La configuración de demostración escucha sólo en loopback. Para un montaje en LAN, usa un entorno HTTPS autorizado, un certificado que el teléfono confíe y un APK de preproducción compilado para esa URL.

Cuando ADB muestre el equipo autorizado en estado `device`, sustituye `SERIE_DE_PRUEBAS` por su serie. Para un emulador con un servidor ADB dedicado, agrega `-P` con su puerto en cada comando. En teléfono se requiere autorizar la depuración USB. La instalación independiente evita reemplazar la aplicación habitual.

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices -l
& $adb -s SERIE_DE_PRUEBAS reverse tcp:4200 tcp:4200
& $adb -s SERIE_DE_PRUEBAS install -r .\.demo-capstone\compilaciones\sistema-trabajos-capstone.apk
```

Para la prueba Room usa sólo un emulador descartable o un equipo dedicado. Compila sin las propiedades Capstone con `:app:assembleDebug :app:assembleDebugAndroidTest`. Ejecuta `:app:connectedDebugAndroidTest` con sólo ese dispositivo disponible. La prueba `RoomAislamientoTest` crea sus propias bases de prueba.

## Orden del recorrido

1. En Oficina, inicia sesión y verifica el indicador Conectado. En **Importar Planilla**, elige **Lectura**, selecciona el Excel y pulsa **Validar sin guardar**. Debe haber 2 filas válidas y 1 rechazada. Importa y verifica el resultado parcial.
2. En **Trabajos**, busca `D-LECT-DESPACHO` y luego `CC-7001`. Comprueba los filtros y asigna ese Trabajo a Norte Demo. Abre Android con `demo.terreno`, revisa **Mi Ruta** y **Apoyo a Cuadrilla**. `D-LECT-APOYO` está asignado a otro Trabajador de Norte Demo.
3. Abre `D-LECT-DESPACHO`. Encuadra la cifra del patrón con la cámara y observa el ROI y el consenso OCR. Confirma o corrige el Índice de Consumo a `012345`, registra `M-TERRENO-DITECSA` como Medidor de terreno y guarda la fotografía. Con la cuenta ya autenticada y el Trabajo descargado, interrumpe el acceso al backend retirando el reverse de esa serie, sin desactivar el permiso de ubicación. En el computador ejecuta `& $adb -s SERIE_DE_PRUEBAS reverse --remove tcp:4200`. Guarda el Cierre y comprueba el pendiente después de cerrar y abrir la app. Restablece el reverse y comprueba que sincroniza una vez.
4. Vuelve a Oficina. Abre **Alertas pendientes**, compara Excel con terreno y revisa la Evidencia y la sugerencia OCR. Aprueba el cambio de Medidor. Abre **Novedades** y **Resumen de Cierres** en Excel o en un lector local. La discrepancia de Medidor genera una Alerta; el Índice de Consumo sugerido y el corregido se conservan como campos de revisión.

## Recuperación y contingencia

| Incidente | Acción durante la exposición |
|---|---|
| Sin Internet | Mantén Oficina en la red local del equipo y Android por USB. MySQL, API y Angular se ejecutan localmente. |
| Backend o MySQL detenidos | Ejecuta `Iniciar` y `Comprobar` para el mismo perfil. Lee `web.stderr.log` y `mysql.log` dentro del perfil. Si el puerto pertenece a otro proceso, conserva ese proceso y usa otro perfil y puertos; recompila el APK si cambia el puerto HTTP. |
| Emulador en `offline` | Usa un teléfono de pruebas ya autorizado con el APK Capstone y ADB reverse. Si no hay uno operativo, recorre la Oficina en vivo con `D-LECT-RESPALDO` y explica el Cierre offline con los resultados de las pruebas disponibles. |
| Cámara u OCR | Comprueba permiso, enfoque e iluminación. Si hay foto y falla el OCR, introduce la lectura manualmente. Si no hay foto, presenta la Evidencia de respaldo. |
| GPS desactivado o sin posición reciente | Habilita ubicación, concede permiso y reintenta. Si sigue sin señal, conserva el Cierre sin confirmar y usa la Alerta de respaldo en Oficina. |
| Sincronización pendiente | Restablece ADB reverse y comprueba la API. Vuelve a entrar con el mismo titular si venció la sesión. Conserva el trabajo pendiente y su fotografía. |
| Evidencia no visible | Revisa API, permisos y el volumen local de Evidencias. Abre la captura del ensayo para seguir la explicación, indicando que es un respaldo. |

Para guardar un respaldo privado de MySQL y Evidencias, ejecuta el primer comando con el perfil sin escrituras en curso. Para recuperar un estado limpio, prepara un perfil nuevo y vuelve a generar la Alerta de respaldo. Así queda disponible el perfil anterior para diagnóstico.

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Respaldo -Perfil presentacion
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\demo\demo.ps1 -Accion Detener -Perfil presentacion
```

## Validación y material de respaldo

- Suites completas, 21 Angular, 36 backend y 46 unitarias Android. Builds Angular local y producción, APK Capstone y APK de instrumentación generados.
- MySQL real, instalación limpia y heredada, autenticación, revocación, filtros, despacho, reimportación protegida y concurrencia de Cierres y Alertas.
- Ensayo real con Edge y MySQL, 2 filas válidas y 1 rechazada, validación sin escrituras, despacho, Alerta resuelta, dos XLSX leídos, y redirección a Login al vencer el JWT. Una respuesta descartada tras persistir el Cierre dejó un solo registro y un solo JPEG al reintentar. Se comprobó el reinicio de los servicios.
- Evidencia del ensayo en `.demo-capstone/ensayo-final/artefactos/`. Incluye capturas reales de Oficina y exportaciones XLSX. La Evidencia del ensayo proviene de una entrada sintética a la API, identificada como tal.
- El SDK presentó `emulator-5564 offline` y ADB no pudo leer `sys.boot_completed`. Se ejecutó el SQL de Room 1→3 y 2→3 en SQLite. La instrumentación en Android, cámara, consenso OCR, GPS y sincronización física requieren un dispositivo de pruebas operativo.

Para repetir el ensayo con Edge, prepara e inicia un perfil de nombre `ensayo-*` en los puertos de demo, y ejecuta los pasos en orden. Cada ensayo usa una base inicial para registrar pérdida de respuesta y reintento sobre el mismo evento.

```powershell
node backend/tools/capturar-demo-capstone.js ensayo-final oficina
node backend/tools/verificar-demo-capstone.js ensayo-final terreno
node backend/tools/capturar-demo-capstone.js ensayo-final revision
node backend/tools/verificar-demo-capstone.js ensayo-final revision
```
