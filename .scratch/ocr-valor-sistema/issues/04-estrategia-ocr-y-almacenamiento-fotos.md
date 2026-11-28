# Investigación técnica: Librería OCR en Android y almacenamiento de fotos

Type: research
Status: resolved

## Question

Investigar en el código actual de `Android/ProyectoGas` y `backend/` para fundamentar las decisiones técnicas:

1. ¿Qué arquitectura de dependencias usa actualmente `Android/ProyectoGas` y qué opción de OCR on-device (ej. Google ML Kit Text Recognition v2 + CameraX) encaja mejor para trabajar 100% offline leyendo dígitos enteros de medidores?
2. ¿Cómo está desplegado el backend (`backend/package.json`, `.env.example`, almacenamiento disponible) y cuál es la opción más simple y segura para almacenar las fotografías de evidencia (disco local vs. almacenamiento de objetos externo)?

## Answer

1. **Arquitectura actual de `Android/ProyectoGas` y estrategia OCR**:
   - **Stack observado**: Kotlin `2.2.10`, Jetpack Compose (Material 3, `minSdk = 26`, `targetSdk = 37`), Navigation Compose, ViewModel, Retrofit 2 + OkHttp, DataStore Preferences (`Android/ProyectoGas/app/build.gradle.kts`, `gradle/libs.versions.toml`). No tiene aún Room, WorkManager, CameraX ni permisos de cámara/GPS en `AndroidManifest.xml`.
   - **Opción OCR recomendada (100% offline)**: **Google ML Kit Text Recognition v2 (bundled)** (`com.google.mlkit:text-recognition`) + **CameraX** (`camera-core`, `camera-camera2`, `camera-lifecycle`, `camera-view`). Al usar el artefacto bundled, el modelo de reconocimiento viaja dentro del APK y funciona sin conexión desde el primer uso. Se procesa el frame/foto filtrando dígitos enteros para prellenar el campo editable de **Índice de Consumo**.
   - **Cola offline y permisos**: Agregar `CAMERA`, `ACCESS_FINE_LOCATION` y `ACCESS_COARSE_LOCATION` al manifest, **Play Services Location** (`FusedLocationProviderClient`) para GPS real, **Room** para persistir la cola local de cierres pendientes y **WorkManager** para subir `POST /api/trabajos/:id/cierre` al recuperar señal. Comprimir la foto en JPEG (máx. ~1280px, calidad ~75-80%) antes de encolarla y eliminar el archivo local tras confirmar `200 OK` del servidor.

2. **Despliegue de `backend/` y almacenamiento de fotografías**:
   - **Stack observado**: Node.js + Express `^5.2.1`, `mysql2`, `multer ^2.4.0`, `xlsx`, `jsonwebtoken` (`backend/package.json`, `backend/src/server.js`). `.env.example` solo define `PORT` y credenciales MySQL; no hay SDKs ni variables de S3/GCS.
   - **Opción recomendada**: **Almacenamiento en disco local** del servidor usando `multer.diskStorage` en un directorio configurable por env (`UPLOADS_DIR`, por defecto `./uploads/evidencias/YYYYMM/`), guardando la ruta relativa en `lecturas_ocr.foto_url` y sirviendo las imágenes a `web-oficina` mediante un endpoint protegido con `verificarToken` (ej. `GET /api/evidencias/:periodo/:archivo`). Es la alternativa más simple, sin costos ni dependencias externas, y compatible con una migración futura a S3/R2 manteniendo `foto_url` abstracta.
