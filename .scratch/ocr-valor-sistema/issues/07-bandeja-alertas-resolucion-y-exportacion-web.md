# 07: Bandeja de alertas, resolución de discrepancias y exportación en web-oficina

**What to build:** Incorporar en backend y `web-oficina` la gestión de alertas de discrepancia y conflictos Excel vs. Terreno, con panel comparativo lado a lado, acciones de resolución auditadas en `Historial de Cambios` y exportación `.xlsx` filtrable para la empresa mandante.

**Blocked by:** 05, 06

**Status:** resolved

- [ ] El backend expone `GET /api/alertas` (filtrable por estado y tipo), `POST /api/alertas/:id/resolver` (`APROBAR_MEDIDOR`, `DESCARTAR`, `MANTENER_TERRENO`, `ACEPTAR_EXCEL`, `REABRIR_TRABAJO`) y `GET /api/trabajos/exportar` (`.xlsx`).
- [ ] Cada resolución queda registrada en `Historial de Cambios`; `REABRIR_TRABAJO` devuelve el `Trabajo` a `PENDIENTE` para reintento en terreno conservando la evidencia previa en `lecturas_ocr`.
- [ ] La vista de `Trabajos` en `web-oficina` muestra la pestaña **"Alertas pendientes"** con contador en tiempo real y un botón **"Exportar Novedades (.xlsx)"** filtrable por fechas y `Tipo de Trabajo`.
- [ ] El panel de revisión muestra foto de evidencia ampliable, índice OCR, GPS/hora de terreno y tabla comparativa **Excel vs. Terreno**, habilitando las acciones correspondientes con observación opcional del supervisor.
- [ ] Las pruebas de backend y los specs Angular (`*.spec.ts`) verifican el filtrado de alertas, la ejecución de resoluciones y la generación/descarga del reporte `.xlsx`.
