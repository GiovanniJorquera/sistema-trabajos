# Reglas de Negocio y Clasificación de Trabajos (Versión 1.2)

## 1. Prioridad de Clasificación de Resultados

| Prioridad | Condición | Resultado |
| :--- | :--- | :--- |
| **1 (Máxima)** | Acción de **Corte** o **Reposición** conocida como realizada | `COMPLETADO` |
| **2** | Acción conocida como fallida (casa cerrada, sin acceso, etc.) | `FALLIDO` |
| **3** | Acción vacía/nula O estado de plataforma en (`ASIGNADO`, `EN PLANIFICACION`, `EN RUTA`) sin resultado final | `PENDIENTE` |
| **4** | Acción ingresada desconocida o contradictoria con las reglas fijas | `POR_REVISAR` |

> **Nota de prioridad:** Si la plataforma reporta `EN RUTA` pero el Excel incluye una acción final válida (ej. "DESCONEXION REALIZADA CON CAJA"), **prevalece la acción final** (`COMPLETADO`).

### Clasificación de Lectura

Las importaciones de tipo `LECTURA` usan el mismo catálogo canónico de `Resultado`:

| Acción o clave de Lectura | Resultado |
| :--- | :--- |
| `LECTURA EFECTIVA` | `COMPLETADO` |
| `CASA CERRADA`, `SIN ACCESO`, `MEDIDOR ILEGIBLE`, `SIN MEDIDOR`, `OBSTACULO / PELIGRO` | `FALLIDO` |
| Clave desconocida o sin correspondencia | `POR_REVISAR` |
| Sin acción final ni clave conocida | `PENDIENTE` |

`Clave Obs.` se conserva como observación y no modifica el `Resultado`.
Cuando una planilla no entrega `Aviso`, se genera una clave mensual con formato
`idServicio-YYYYMM` para evitar colisiones entre períodos.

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

---

## 8. Cierre de trabajos desde Android

Un cierre registrado desde Android es una operación de terreno y requiere:

- Identificador único `client_event_id` para asegurar idempotencia.
- Fotografía JPEG de evidencia.
- Coordenadas `gps_lat` y `gps_lng`.
- Fecha real de ejecución `cerrado_en`.
- Acción y `Resultado` válidos.
- Índice de consumo e índice sugerido por OCR cuando el trabajo sea una `Lectura`.
- Confirmación o corrección manual de `Medidor`.
- `Número de Sello` opcional para `Corte`.

Al confirmar el cierre:

- Se establece `origen_cierre = ANDROID`.
- Se registra el ejecutor real en `trabajador_id`.
- El trabajo queda protegido frente a estados intermedios posteriores de una `Importación`.
- El resultado local se mantiene aunque no exista conectividad; el cierre queda en cola hasta sincronizarse.
- Un reintento con el mismo `client_event_id` no duplica la lectura, la evidencia ni la actualización del trabajo.

Android separa la atención de la cuadrilla en:

- **Mi Ruta**: trabajos asignados al `Trabajador`, trabajos sin trabajador asignado dentro de su cuadrilla o marcados como propios por el backend.
- **Apoyo a Cuadrilla**: trabajos de compañeros de la misma cuadrilla.

---

## 9. Discrepancias y alertas

Las discrepancias detectadas por OCR o por una reimportación pueden generar una alerta:

- `MEDIDOR_DISCREPANTE`
- `MEDIDOR_NUEVO`
- `CONFLICTO_RESULTADO`
- `CONFLICTO_CUADRILLA`

Una alerta conserva los valores de Excel y de terreno y puede quedar:

- `PENDIENTE`
- `RESUELTA`
- `DESCARTADA`

Las resoluciones disponibles son:

- `APROBAR_MEDIDOR`: actualiza el catastro con el `Medidor` de terreno.
- `DESCARTAR`: rechaza una discrepancia sin actualizar el trabajo.
- `MANTENER_TERRENO`: preserva el cierre registrado desde Android.
- `ACEPTAR_EXCEL`: acepta el resultado o la cuadrilla provenientes de la importación.
- `REABRIR_TRABAJO`: devuelve el trabajo a `PENDIENTE`, preservando la evidencia previa.

Cada resolución de supervisión debe registrar usuario, acción, observación y cambios de
valores en `Historial de Cambios`.

---

## 10. Evidencias y exportación

Las evidencias de cierre se almacenan en el servidor bajo `UPLOADS_DIR`, organizadas por
período `YYYYMM`, y se referencian desde `lecturas_ocr.foto_url`.

El acceso a una evidencia requiere autenticación JWT. Las rutas protegidas pueden
consultar alertas, resolverlas y exportar novedades en formato `.xlsx` solo para
usuarios `ADMIN` u `OFICINA` autorizados.