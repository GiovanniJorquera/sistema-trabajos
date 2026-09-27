# Reglas de Negocio y Clasificación de Trabajos

Este documento define la lógica de clasificación, actualización y asignación de datos importados desde los archivos Excel de **Cortes** y **Reposiciones**.

---

## 1. Tabla de Clasificación Inicial de Resultados

| Tipo | Acción / Respuesta del Excel | Clasificación (`resultado`) |
| :--- | :--- | :--- |
| **Corte** | Desconexión Realizada con Caja | `COMPLETADO` |
| **Corte** | Desconexión Realizada con Sello | `COMPLETADO` |
| **Corte** | Casa cerrada | `FALLIDO` |
| **Corte** | Medidor otra compañía | `FALLIDO` |
| **Corte** | No permite acceso | `FALLIDO` |
| **Corte** | Sin acceso | `FALLIDO` |
| **Reposición** | Conexión Realizada | `COMPLETADO` |
| **Reposición** | Conexión Realizada pago en terreno | `COMPLETADO` |
| **Reposición** | Sin Acceso | `FALLIDO` |
| **Reposición** | Sin medidor | `FALLIDO` |

---

## 2. Definición de Estados Pendientes (`PENDIENTE`)

Un trabajo se clasificará como **`PENDIENTE`** si cumple cualquiera de las siguientes condiciones:

1. **Campo de Acción Vacío o Nulo:** El registro ingresó en el Excel pero la columna de acción/respuesta viene sin información.
2. **Estado en Proceso:** La columna de estado en la plataforma indica `ASIGNADO`, `EN PLANIFICACION` o `EN RUTA` sin una confirmación de término.
3. **Revisión Manual:** Cualquier acción ingresada que no coincida exactamente con las reglas de la tabla previa quedará inicialmente con estado **`POR_REVISAR`** para no alterar las métricas automáticas.

---

## 3. Estrategia de Actualización de Avisos Duplicados

Cuando un archivo Excel incluye un número de **`aviso`** que ya existe en la base de datos:

* **Upsert (Actualización por Clave Unica):** Se buscará por el campo `aviso`.
* **Si el estado actual es `PENDIENTE` y el nuevo Excel trae un resultado final (`COMPLETADO` / `FALLIDO`):** Se actualizan los campos `accion`, `resultado`, `fecha`, `hora` e `importacion_id`, manteniendo el registro original actualizado.
* **Si el registro ya figuraba como `COMPLETADO`:** Se registra un log/historial de cambios si el nuevo Excel trae modificaciones, pero no se duplica la fila en la tabla `trabajos`.

---

## 4. Vinculación de Cuadrillas

1. **Mapeo Automatizado:** Durante el procesamiento de cada fila, se extrae el texto de la columna de cuadrilla.
2. **Búsqueda/Creación:**
   * Si la cuadrilla existe en la tabla `cuadrillas`, se vincula su `id`.
   * Si la cuadrilla no existe, el sistema la creará automáticamente en estado activo y le asignará el trabajo.
3. **Múltiples Integrantes:** Los trabajos en la app móvil se filtran por la `cuadrilla_id` asociada al usuario logueado. Todos los trabajadores pertenecientes a esa cuadrilla verán los mismos asignados.