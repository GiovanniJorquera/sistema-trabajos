# Directrices y Reglas del Proyecto: Sistema Trabajos

Este repositorio contiene la plataforma integral de gestión de trabajos en terreno y oficina (cortes y reposiciones de gas).

## 1. Arquitectura y Componentes

1. **Backend (`backend/`):**
   - Runtime: Node.js (CommonJS), Express.
   - Base de datos: MySQL (`mysql2`), con migraciones y scripts como `init-db.js` y `update-schema.js`.
   - Autenticación: JWT (`jsonwebtoken`) con middleware `verificarToken` y `permitirRoles`. Contraseñas con `bcryptjs`.
   - Procesamiento: Carga de planillas Excel (`xlsx`, `multer`).
   - Entrada principal: `backend/src/server.js`.

2. **Web Oficina (`web-oficina/`):**
   - Framework: Angular 22 (standalone components, TypeScript).
   - Estilos: Bootstrap 5.
   - Propósito: Panel de administración para gestión de personal, importaciones, asignación y auditoría de trabajos.

3. **Aplicación Móvil (`Android/ProyectoGas/`):**
   - Entorno: Android Studio, Kotlin/Java, Gradle KTS.
   - Propósito: Herramienta de campo para técnicos en terreno, sincronización de estados, captura de ubicación geográfica y reportes.

4. **Documentación Oficial (`documentacion/`):**
   - `reglas-negocio.md`: Definición formal de prioridades, estados y normalización.
   - `bitacora-implementacion.md`: Historial de desarrollo y requerimientos de endpoints.

---

## 2. Reglas de Negocio Estrictas

1. **Identificación Única de Trabajos:**
   - La clave única se compone estrictamente de **`tipo + aviso`** (ej. `CORTE + 12345` es independiente de `REPOSICION + 12345`).
   - Debe mantenerse la restricción de base de datos `UNIQUE KEY uk_tipo_aviso (tipo, aviso)`.

2. **Prioridad de Clasificación de Estados:**
   - **Prioridad 1 (COMPLETADO):** Acción de Corte o Reposición efectivamente realizada. Prevalece sobre estados intermedios de plataforma como `EN RUTA`.
   - **Prioridad 2 (FALLIDO):** Acción fallida conocida (ej. casa cerrada, sin acceso, etc.).
   - **Prioridad 3 (PENDIENTE):** Acción vacía/nula o estado en plataforma (`ASIGNADO`, `EN PLANIFICACION`, `EN RUTA`) sin resultado final.
   - **Prioridad 4 (POR_REVISAR):** Acción desconocida o contradictoria con las reglas fijas.

3. **Normalización y Auditoría:**
   - Todo texto de estados y acciones debe normalizarse eliminando espacios superfluos y convirtiendo a mayúsculas.
   - Siempre debe conservarse el valor original importado del archivo Excel para auditoría.

4. **Trazabilidad e Historial de Cambios:**
   - Cualquier modificación o reimportación que altere un trabajo existente debe registrarse en la tabla `historial_cambios` (almacenando campo, valor previo, valor nuevo, fecha e `importacion_id`).

---

## 3. Directrices para Desarrolladores y Asistentes

- **Contratos de API:** Cualquier cambio en rutas `/api/*` del backend debe preservar la compatibilidad con el cliente web (`web-oficina`) y la app móvil (`Android/ProyectoGas`).
- **Seguridad:** No exponer `password_hash` en respuestas JSON; mantener roles controlados en endpoints privados.
- **Consultas SQL:** Utilizar consultas parametrizadas a través del pool de `mysql2` para evitar inyección SQL.
- **Separación Estricta de Estilos (CSS/SCSS):** Todos los estilos deben ubicarse exclusivamente en los archivos de hoja de estilo correspondientes (`.scss` o `.css`) de cada componente o globales (`styles.scss`). Queda estrictamente prohibido declarar estilos en línea (`style="..."`) o bloques `<style>` dentro de las plantillas HTML.
- **Estilo de Código y UI (Apple Design Mandatorio):** De ahora en adelante, **todos los componentes, vistas, pantallas, modales, paneles y controles que se generen o modifiquen** deben seguir rigurosamente el modelo de la skill `apple-design` ([`.agents/skills/apple-design/SKILL.md`](.agents/skills/apple-design/SKILL.md) / [`apple-design.md`](apple-design.md)). Deben implementar la estética Apple HIG 2026 (Liquid Glass con `backdrop-filter`, tipografía SF Pro con cifras tabulares `.font-mono-sf`, tarjetas Bento, Inset Grouped lists, Dynamic Action Docks flotantes y micro-animaciones elásticas).

--- 

## Agent skills

### Issue tracker

Local markdown files in `.scratch/<feature>/issues/`. See `docs/agents/issue-tracker.md`.

### Triage labels

Canonical triage roles mapped 1:1 (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context (`GLOSSARY.md` at repo root, ADRs in `docs/adr/`). See `docs/agents/domain.md`.

### Apple Design System

Mandatory UI style guide for all web components. See `.agents/skills/apple-design/SKILL.md` and `apple-design.md`.


