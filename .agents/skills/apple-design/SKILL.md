---
name: apple-design
description: Directrices y patrones de diseño para construir componentes UI siguiendo rigurosamente Apple Human Interface Guidelines (HIG 2026, macOS Sequoia, iOS 18).
---

# Apple Design System (HIG 2026) - Guía Obligatoria de Componentes

Todos los componentes de interfaz de usuario (páginas, modales, barras laterales, tarjetas, tablas y controles) deben construirse siguiendo los principios de diseño de **Apple Human Interface Guidelines (HIG)**.

---

## 1. Principios Fundamentales

1. **Claridad y Foco (Clarity):**
   - El contenido principal es el protagonista; los controles y menús se integran sin saturar visualmente.
   - Textos concisos, jerarquía visual inconfundible y eliminación de ruido gráfico innecesario.

2. **Materiales y Vibrancia (Liquid Glass / Frosted Glass):**
   - Superficies translúcidas con desenfoque de fondo: `backdrop-filter: blur(24px) saturate(190%)`.
   - Bordes de cristal con reflejo especular sutil: `border: 1px solid rgba(255, 255, 255, 0.2)` o `rgba(0, 0, 0, 0.08)`.
   - Sombras difusas y multicapa (evitar sombras duras o excesivamente oscuras).

3. **Profundidad y Resonancia (Depth & Spring Motion):**
   - Animaciones basadas en resortes naturales de Apple (`cubic-bezier(0.16, 1, 0.3, 1)` o `ease-out`).
   - Micro-interacciones táctiles: reducción de escala sutil al pulsar (`transform: scale(0.97)` o `scale(0.98)`).
   - Elevación suave en estados hover (`transform: translateY(-1px)` a `-2px`).

---

## 2. Paleta de Colores y Tokens del Sistema

| Nombre Token | Valor Hex / RGBA | Uso en Interfaz |
| :--- | :--- | :--- |
| **System Blue** | `#007aff` / `#0a84ff` | Acciones primarias, selección activa, links y acentos |
| **System Green** | `#34c759` | Éxito, estado conectado, baja saturación operativa |
| **System Amber / Orange** | `#ff9500` / `#d97706` | Advertencia, pendientes, corona de líder 👑, carga media |
| **System Red / Rose** | `#ff3b30` / `#e11d48` | Acciones destructivas, alta saturación, fallidas |
| **Canvas Background** | `#f2f2f7` | Fondo general de ventana o página (macOS System Canvas) |
| **Glass Surface Light** | `rgba(255, 255, 255, 0.88)` | Tarjetas, barras superiores, modales (con blur) |
| **Glass Surface Dark** | `rgba(28, 28, 30, 0.88)` | Docks flotantes, toolbars de acción oscura (Dynamic Island) |
| **Hairline Border** | `rgba(0, 0, 0, 0.06)` - `rgba(255, 255, 255, 0.18)` | Separadores y contornos ultra delgados |
| **Text Primary** | `#1c1c1e` | Títulos, valores clave, texto principal |
| **Text Secondary** | `#86868b` / `#636366` | Etiquetas, metadatos, subtítulos |

---

## 3. Tipografía (Apple SF Pro Style)

- **Tipografía Base:** `-apple-system, BlinkMacSystemFont, "SF Pro Display", "SF Pro Text", system-ui, sans-serif`.
- **Cifras Numéricas y Claves:** Clase `.font-mono-sf` usando `font-feature-settings: "tnum" on, "zero" on;` para asegurar alineación perfecta de números (IDs, avisos, fechas, contadores).
- **Jerarquía de Encabezados:**
  - *Eyebrow / Categoría:* 10px a 11px, `font-weight: 700`, mayúsculas con espaciado (`letter-spacing: 0.06em`).
  - *Título de Página:* 20px a 24px, `font-weight: 700`, `letter-spacing: -0.02em`.
  - *Sección Grouped:* 11px a 12px, `font-weight: 600`, color secundario, mayúsculas suaves.

---

## 4. Patrones de Componentes Estándar

### A. Ventana macOS (Window Frame & Glass Titlebar)
- Barra superior translúcida fija con semáforo de ventana, buscador central estilo Spotlight (⌘K) y píldora de sincronización en vivo.
- Barra lateral translúcida (Glass Sidebar) agrupada en secciones lógicas con conteos en pastilla.

### B. Tarjetas Bento KPI (Apple Bento Grid)
- Rejilla responsiva con tarjetas de bordes redondeados (14px - 16px).
- Icono en cuadrado con color tintado sutil (`background: rgba(blue, 0.1)`).
- Valor numérico prominente con indicador de tendencia o porcentaje de carga.

### C. Inset Grouped Lists (Estilo macOS / iOS Settings)
- Contenedores de opciones con fondo blanco translúcido, esquinas redondeadas (12px - 14px) y borde hairline.
- Elementos internos separados por divisores ultra delgados (`border-top: 1px solid rgba(0,0,0,0.06)`).

### D. Controles Segmentados (Pill Switcher)
- Botones en píldora contenidos dentro de un riel gris suave (`background: rgba(0, 0, 0, 0.05)`).
- Estado activo con pastilla blanca/azul elevada (`box-shadow: 0 2px 6px rgba(0, 0, 0, 0.12)`).

### E. Floating Action Dock (Dynamic Island / Action Bar)
- Cápsula flotante fija centrada en la parte inferior (`bottom: 24px; border-radius: 999px;`).
- Superficie oscura translúcida con borde de cristal blanco.
- Indicador luminoso de radar pulsante para estados en vivo.
- Botón primario en píldora con resorte al clic.

### F. Modal Sheets (macOS Sequoia Sheet Presentation)
- Presentación en hoja superpuesta con manija superior ergonómica (`.sheet-grabber`).
- Fondo oscurecido con desenfoque (`backdrop-filter: blur(12px)`).
- Tarjetas interiores tipo widget con medidores de saturación (barras horizontales de 4px).

---

## 5. Reglas de Código Estrictas

1. **Separación Total de Estilos (CSS/SCSS):**
   - **PROHIBIDO** el uso de estilos en línea (`style="..."`) o bloques `<style>` en plantillas HTML.
   - Todos los estilos deben pertenecer a archivos `.scss` organizados.
2. **Interactividad Accesible:**
   - Todo botón o enlace interactivo debe tener estado `:hover`, `:active` y `:focus-visible` (Apple Focus Ring: `0 0 0 3px rgba(0, 122, 255, 0.2)`).
   - Mantener cursores tipo `pointer` y estados deshabilitados con opacidad clara (`opacity: 0.55`).
3. **Responsividad Fluida:**
   - Adaptación limpia para iPad / tabletas y pantallas de escritorio compactas mediante media queries fluidas.
