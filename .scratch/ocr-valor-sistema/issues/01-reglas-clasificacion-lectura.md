# Reglas de clasificación y acciones de terreno para Lectura

Type: grilling
Status: resolved

## Question

En `documentacion/reglas-negocio.md` y `backend/src/services/excel.service.js`, solo `CORTE` y `REPOSICION` tienen acciones mapeadas a `COMPLETADO` y `FALLIDO`. Como `LECTURA` es un trabajo operativo real que también se ejecutará y cerrará desde Android con OCR:

1. ¿Qué acciones de terreno son válidas para `LECTURA` (ej. lectura efectiva, casa cerrada, medidor ilegible/empañado, sin acceso) y cómo clasifican en `Resultado` (`COMPLETADO` / `FALLIDO`)?
2. ¿Cómo se mapean las columnas `Clave Lect.` y `Clave Obs.` del Excel de lecturas frente a estas nuevas reglas?

## Answer

1. **Vocabulario unificado de `Resultado`**: `LECTURA` adopta estrictamente los cuatro valores canónicos (`COMPLETADO`, `FALLIDO`, `PENDIENTE`, `POR_REVISAR`), eliminando `"EXITOSO"`. Cuando la lectura está pendiente, `estado_plataforma` refleja el Excel o `ASIGNADO` por defecto (no `"Atendido"`/`"Completado"` fijo).
2. **Catálogo de acciones para `LECTURA`**:
   - **`COMPLETADO`**: `LECTURA EFECTIVA` (índice de consumo capturado/confirmado).
   - **`FALLIDO`**: `CASA CERRADA`, `SIN ACCESO`, `MEDIDOR ILEGIBLE`, `SIN MEDIDOR`, `OBSTACULO / PELIGRO`.
   - **`POR_REVISAR`**: cualquier `Clave Lect.` desconocida recibida desde Excel.
   - `Clave Obs.` se almacena como observación/nota complementaria sin alterar la clasificación del resultado.
3. **Clave única sin colisiones mensuales**: Cuando la planilla de `LECTURA` no traiga un folio/aviso propio, el `aviso` se construirá por periodo/campaña (`idServicio-YYYYMM`) en lugar de `idServicio` puro, preservando el historial mes a mes de cada `Cuenta Contrato`.

