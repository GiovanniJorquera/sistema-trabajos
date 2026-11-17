# Catálogo de Motivos de Trabajos Fallidos y Normalización

Type: grilling
Status: resolved
Blocked by: 

## Question

¿Cuáles son los motivos de fallo reconocidos contractualmente por la distribuidora de gas (ej. "CASA CERRADA", "SIN ACCESO AL MEDIDOR", "MORADOR OPONE RESISTENCIA", "DIRECCIÓN INEXISTENTE", "PERRO BRAVO", "FUGA DETECTADA"), cómo se codifican en la base de datos y cómo debe seleccionarlos el técnico en el celular para que no haya ambigüedad?

## Answer

Se establece el diseño formal acordado mediante el proceso de Grilling y formalizado en [ADR 0003](../../docs/adr/0003-catalogo-motivos-trabajos-fallidos.md):

### 1. Estructura de Base de Datos
- **Tabla relacional `motivos_fallo`:**
  - `id INT AUTO_INCREMENT PRIMARY KEY`
  - `codigo VARCHAR(50) UNIQUE NOT NULL`
  - `descripcion VARCHAR(150) NOT NULL`
  - `aplica_a ENUM('CORTE', 'REPOSICION', 'AMBOS') DEFAULT 'AMBOS'`
  - `requiere_foto BOOLEAN DEFAULT TRUE`
  - `activo BOOLEAN DEFAULT TRUE`
  - `created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`
- **Extensión de `trabajos`:**
  - `motivo_fallo_id INT NULL` (FK a `motivos_fallo.id`)
  - `observacion_fallo VARCHAR(255) NULL`
  - `accion VARCHAR(100)`: se poblará automáticamente con `motivos_fallo.descripcion` para preservar retrocompatibilidad.

### 2. Catálogo Canónico Inicial (Seed)
| Código | Descripción Contractual | Aplica a | Requiere Foto |
| :--- | :--- | :--- | :--- |
| `CASA_CERRADA` | Casa cerrada / Sin moradores | AMBOS | Sí |
| `SIN_ACCESO` | Sin acceso a medidor / Obstáculo físico | AMBOS | Sí |
| `NO_PERMITE` | Morador opone resistencia / No permite acceso | AMBOS | Sí |
| `DIRECCION_NO_EXISTE` | Dirección no existe o no corresponde | AMBOS | Sí |
| `PERRO_BRAVO` | Peligro inminente / Animal bravo | AMBOS | Sí |
| `MEDIDOR_OTRA_CIA` | Medidor pertenece a otra compañía | CORTE | Sí |
| `YA_CORTADO` | Servicio ya suspendido con anterioridad | CORTE | Sí |
| `SIN_MEDIDOR` | Instalación sin medidor físico | REPOSICION | Sí |
| `FUGA_RIESGO` | Fuga detectada / Riesgo en instalación receptora | REPOSICION | Sí |
| `YA_CONECTADO` | Servicio ya se encuentra activo / habilitado | REPOSICION | Sí |

### 3. Flujo en la Aplicación Móvil Android
1. **Sincronización:** La app descarga el catálogo desde `GET /api/catalogos/motivos-fallo` y lo persiste en SQLite/Room.
2. **Selección contextual:** Al marcar un trabajo como `FALLIDO`, el selector desplegable filtra exclusivamente los motivos aplicables al `tipo` de trabajo (`CORTE` o `REPOSICION`).
3. **Evidencia obligatoria:** La UI bloquea la confirmación si no se ha capturado al menos 1 fotografía (`FACHADA` o `IMPEDIMENTO`) y ubicación GPS válida.
4. **Desacoplamiento:**
   - La orden se sincroniza en lote de metadatos vía `POST /api/trabajos/sincronizar-batch` (`resultado: "FALLIDO"`, `motivo_fallo: "CASA_CERRADA"`, GPS y timestamp).
   - La imagen comprimida (~300-500 KB) se sube asíncronamente con `WorkManager` a `POST /api/trabajos/:id/evidencias`.

### 4. Normalización en Importación Excel (`excel.service.js`)
- Incorporación de diccionario de homologación de variantes y sinónimos a los códigos oficiales.
- Cualquier causal fallida no mapeable se clasifica estrictamente como `POR_REVISAR` bajo la Regla 4 de negocio.

### 5. Gestión y Reasignación en Web de Oficina
- Los supervisores pueden reabrir trabajos en estado `FALLIDO` a `PENDIENTE` para un segundo intento o visita vespertina con otra cuadrilla.
- Toda reapertura o modificación genera automáticamente una entrada en `historial_cambios`.
