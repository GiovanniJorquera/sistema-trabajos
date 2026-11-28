# Flujo de resolución de discrepancias y alertas en web-oficina

Type: grilling
Status: resolved

## Question

Acordamos que `web-oficina` recibirá alertas en dos casos: (a) discrepancia de catastro (el medidor físico difiere o faltaba en el Excel) y (b) conflicto cuando una reimportación de Excel contradice un cierre previo de Android.

1. ¿Qué acciones concretas debe poder tomar un supervisor en `web-oficina` sobre cada tipo de alerta (ej. aprobar actualización de medidor, elegir ganador entre Excel vs. Terreno, descartar alerta)?
2. ¿Se necesita exportar un reporte/planilla de novedades de catastro y cierres para devolver a la empresa mandante?

## Answer

1. **Discrepancias de catastro (`Medidor`)**: El supervisor en `web-oficina` dispone de dos acciones:
   - **Aprobar actualización**: actualiza el `Medidor` en el registro del `Trabajo`, deja traza en el `Historial de Cambios` y marca la alerta como resuelta.
   - **Descartar / Mantener Excel**: conserva el `Medidor` original de la `Importación` y cierra la alerta con observación del supervisor.
2. **Conflictos de `Importación` vs. Cierre en Terreno (`origen_cierre = ANDROID`) y reintentos**: El supervisor dispone de tres acciones:
   - **Mantener Terreno**: descarta el conflicto y preserva el cierre/resultado de Android.
   - **Aceptar Excel**: aplica el `Resultado` o `Cuadrilla` de la `Importación` y registra el cambio en `Historial de Cambios`.
   - **Reabrir para reintento**: devuelve el `Trabajo` a `PENDIENTE` para que vuelva a aparecer en Android para la `Cuadrilla`, conservando la evidencia y lecturas previas.
3. **Bandeja y UX en `web-oficina`**: Filtro/pestaña **"Alertas pendientes"** integrada en la vista de `Trabajos` (con badge contador) + panel lateral/modal de detalle con foto de evidencia, lectura OCR y comparativa **Excel vs. Terreno** lado a lado.
4. **Exportación para la empresa mandante**: Botón de exportación a `.xlsx` en `web-oficina`, filtrable por rango de fechas y `Tipo de Trabajo`, con `Aviso`, `Cuenta Contrato`, `Medidor` (original y actualizado), `Índice de Consumo`, `Resultado`, `Acción`, `Cuadrilla`, `Trabajador`, fecha de cierre y referencia a la foto de evidencia.
