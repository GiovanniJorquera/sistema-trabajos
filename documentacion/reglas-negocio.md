# Reglas de Negocio y Clasificación de Trabajos (Versión 1.1)

## 1. Prioridad de Clasificación de Resultados

| Prioridad | Condición | Resultado |
| :--- | :--- | :--- |
| **1 (Máxima)** | Acción de **Corte** o **Reposición** conocida como realizada | `COMPLETADO` |
| **2** | Acción conocida como fallida (casa cerrada, sin acceso, etc.) | `FALLIDO` |
| **3** | Acción vacía/nula O estado de plataforma en (`ASIGNADO`, `EN PLANIFICACION`, `EN RUTA`) sin resultado final | `PENDIENTE` |
| **4** | Acción ingresada desconocida o contradictoria con las reglas fijas | `POR_REVISAR` |

> **Nota de prioridad:** Si la plataforma reporta `EN RUTA` pero el Excel incluye una acción final válida (ej. "DESCONEXION REALIZADA CON CAJA"), **prevalece la acción final** (`COMPLETADO`).

---

## 2. Clave Única de Identificación

Un trabajo se identifica de forma unívoca en el sistema mediante la combinación de **`tipo + aviso`**:

* `CORTE` + `12345` es independiente de `REPOSICION` + `12345`.
* En la base de datos se aplica una restricción de unicidad compuesta: `UNIQUE KEY uk_tipo_aviso (tipo, aviso)`.

---

## 3. Trazabilidad e Historial de Cambios

Cuando una reimportación modifica un trabajo existente (ej. un aviso que pasa de `PENDIENTE` a `COMPLETADO`):

1. Se genera un registro en la tabla `historial_cambios`.
2. Se almacenan: el campo modificado, el valor anterior, el valor nuevo, la fecha del cambio y la `importacion_id` que originó la actualización.

---

## 5. Normalización de datos

Las acciones y estados se normalizarán para su comparación,
eliminando espacios innecesarios y convirtiendo el texto
a mayúsculas.

Se conservará el valor original del Excel para auditoría.

---

## 6. Identificación única de trabajos

La clave de identificación inicial será la combinación
de tipo de trabajo y aviso:

- CORTE + AVISO
- REPOSICION + AVISO

Antes de importar se comprobará que esta combinación
no esté duplicada en la base de datos.

---

## 7. Historial de cambios

Las modificaciones de trabajos existentes que deban
registrarse conservarán los valores anteriores y nuevos,
la fecha del cambio y la importación que lo originó.