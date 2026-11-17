# Apple Design System - Regla Canónica de UI

Este archivo formaliza el estándar de diseño de interfaz para todo el proyecto **Sistema Trabajos**.

La especificación completa, patrones de componentes, paleta de colores, tipografía SF Pro y reglas de interacción se encuentran documentadas en:
👉 [`.agents/skills/apple-design/SKILL.md`](.agents/skills/apple-design/SKILL.md)

## Regla Mandatoria para Desarrolladores y Agentes:
1. **Todo componente nuevo** (páginas, paneles, modales, tablas, botones, formularios) debe seguir fielmente los lineamientos de Apple HIG 2026 / macOS Sequoia / iOS 18 especificados en la skill `apple-design`.
2. **Cero estilos en línea:** Se prohíbe terminantemente el uso de atributos `style="..."` o etiquetas `<style>` dentro de las plantillas HTML. Todos los estilos deben residir en los archivos `.scss` correspondientes.
3. **Materiales Glassmorphism y Micro-interacciones:** Utilizar `backdrop-filter: blur(...) saturate(...)`, sombras suaves multicapa y resortes elásticos en estados activos y hover.
