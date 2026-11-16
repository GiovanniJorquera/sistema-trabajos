# Asignación y Despacho de Trabajos en Web Oficina

Type: prototype
Status: resolved
Blocked by: 05

## Question

¿Cómo debe ser la experiencia interactiva en la pantalla de Trabajos para que el operador de oficina asigne cuadrillas a los trabajos:
1. Un selector directo en el Inspector Lateral para asignación individual, mostrando `Cuadrilla (Líder: Nombre)`.
2. Un modal/panel de selección múltiple (checkboxes) para despacho masivo por comuna/sector que muestre la carga actual de cada cuadrilla y su líder?

## Answer

Se rediseñó e implementó la experiencia completa de Asignación y Despacho aplicando rigurosamente el **Apple Design System (Human Interface Guidelines - HIG 2026)** en toda la pantalla de Trabajos (`/trabajos`):

### 1. Principios de Apple HIG Aplicados

- **Materiales y Vibrancia (Liquid Glass):**
  - Uso de superficies multicapa con `backdrop-filter: blur(28px) saturate(210%)` y bordes translúcidos con reflejo especular (`inset 0 1px 0 rgba(255, 255, 255, 0.15)`).
- **Tipografía y Legibilidad (SF Pro Display & SF Pro Text):**
  - Escala jerárquica con subtítulos tracked en mayúsculas (`letter-spacing: 0.06em`).
  - Cifras tabulares monospaced (`font-mono-sf`, `tnum`, `zero`) para IDs, fechas y contadores de balance.
- **Micro-interacciones y Resortes (Spring Animations):**
  - Respuestas de presión táctil (`transform: scale(0.97)` / `scale(0.98)`).
  - Elevación suave en hover (`translateY(-2px)`) con sombras difusas proporcionales (`box-shadow: 0 8px 24px rgba(0, 122, 255, 0.16)`).

---

### 2. Componentes Rediseñados bajo Apple HIG

#### A. Floating Action Dock (Estilo Dynamic Island)
- **Cápsula Flotante Flotante:** Emerge con animación elástica al centro inferior al marcar 1 o más trabajos.
- **Faro Radar Pulsante:** Punto verde esmeralda (`#34c759`) con animación continua de pulsos radiales.
- **Contador Dinámico:** Muestra el número total de órdenes y el desglose en tiempo real (`X Cortes • Y Reposiciones`).
- **Separador Hairline:** Línea divisoria translúcida vertical.
- **Botón Pill Primario:** Degradado Apple Blue (`#0a84ff` a `#0071e3`) con icono de rayo ⚡ y brillo superior.
- **Botón Circular de Limpieza:** Botón de vidrio oscuro con micro-interacción de salida.

#### B. Modal Sheet de Despacho (macOS Sequoia Sheet Presentation)
- **Sheet Grabber:** Manija superior ergonómica tipo cápsula (`width: 38px; height: 5px; border-radius: 999px`).
- **Backdrop Blur:** Oscurecimiento cinematográfico suave con desenfoque de fondo de 12px.
- **Rejilla Bento de Cuadrillas:**
  - Tarjetas tipo widget con bordes suaves de 14px de radio.
  - Indicador de saturación en píldora con punto de color y texto dinámico.
  - **Medidor de Carga Visual:** Barra continua horizontal de progreso de 4px con colores del sistema Apple:
    - **Verde Sistema (`#34c759`):** 0 a 5 trabajos pendientes (Baja carga).
    - **Naranja Sistema (`#ff9500`):** 6 a 20 trabajos pendientes (Carga media).
    - **Rojo Sistema (`#ff3b30`):** > 20 trabajos pendientes (Alta saturación).
  - **Líder Destacado:** Insignia ámbar con corona 👑 y tipografía de alto contraste.
  - **Botón de Asignación por Tarjeta:** Botón tintado que se transforma en azul sólido al hacer hover, con flecha de desplazamiento animada (`→`).

#### C. Asignación Individual en Inspector Lateral (Apple Inset Grouped)
- Estilo *Apple Settings / macOS System Settings*:
  - Encabezado de sección con tracking elegante (`ASIGNACIÓN DE CUADRILLA`).
  - Selector desplegable personalizado con glifo chevron (`⌄`) y anillo de enfoque Apple Focus Ring (`0 0 0 3px rgba(0, 122, 255, 0.2)`).
  - Botón primario *"Guardar Asignación"* con estado visual de progreso.
  - Toast de confirmación de éxito con punto verde y animación de entrada.

---

### 3. Soporte de API Backend (`/api/trabajos`)
- `PUT /api/trabajos/:id/cuadrilla`: Asignación individual con registro de auditoría en `historial_cambios`.
- `POST /api/trabajos/asignar-masivo`: Despacho en lote de IDs a una cuadrilla destino.
- `GET /api/trabajos/cuadrillas-carga`: Consulta en tiempo real de cuadrillas con conteo de carga operativa (pendientes y asignados).

---

### 4. Batería de Pruebas Automatizadas TDD (4 Costuras)

1. **Costura 1 (API HTTP Backend - `backend/tests/trabajos-cuadrilla-api.test.js`):**
   - 8 tests pasando: contratos REST, validaciones 400 Bad Request, RBAC (401/403) y endpoints `GET /cuadrillas-carga`, `PUT /:id/cuadrilla`, `POST /asignar-masivo`.
2. **Costura 2 (Repositorio y Reglas de Negocio - `backend/tests/trabajo-repository.test.js`):**
   - 5 tests pasando: validación de existencia 404 de cuadrilla activa, idempotencia en `historial_cambios`, desasignación `null` auditada como `SIN_ASIGNAR`, y despacho masivo.
3. **Costura 3 (Componente Frontend Angular - `web-oficina/src/app/features/trabajos/trabajos/trabajos.spec.ts`):**
   - 12 tests pasando: lógica de selección múltiple (Dock Flotante), cálculo de resumen (cortes, reposiciones, comunas), apertura/cierre de modal sheet, despacho masivo con actualización reactiva y asignación individual en inspector.
4. **Costura 4 (Cliente HTTP Angular - `web-oficina/src/app/core/services/trabajo.spec.ts`):**
   - 8 tests pasando: serialización rigurosa de `HttpParams` (incluyendo trim de búsqueda y omisión de undefined), `obtenerCargaCuadrillas()`, `asignarCuadrilla()` y `asignarCuadrillaMasivo()` tanto para asignaciones como desasignaciones (`null`).
   - Total test suite Angular: 26 tests pasando (7 archivos de pruebas) + build de producción limpio (`ng build`).

