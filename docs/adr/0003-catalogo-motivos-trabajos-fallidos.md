# ADR 0003: Catálogo Canónico de Motivos de Trabajos Fallidos y Normalización Contractual

## Estado
Aceptado

## Contexto
En la operación de cortes y reposiciones de gas, un porcentaje significativo de visitas en terreno no logra ejecutarse por impedimentos físicos, de seguridad o legales (ej. casas cerradas, moradores que se oponen, perros bravos, medidores inexistentes o de otra compañía).
Históricamente, la falta de un catálogo estructurado generaba:
1. Dispersión de textos libres o variantes arbitrarias en planillas Excel importadas.
2. Rechazos y multas por parte de la empresa distribuidora de gas al recibir motivos no contractuales o carentes de evidencia gráfica probatoria.
3. Inconsistencia entre los registros del aplicativo móvil Android y la Web de Oficina.

## Decisiones de Arquitectura y Negocio

1. **Tabla de Catálogo en Base de Datos (`motivos_fallo`):**
   Se crea una tabla relacional dedicada con el siguiente esquema:
   - `id INT AUTO_INCREMENT PRIMARY KEY`
   - `codigo VARCHAR(50) UNIQUE NOT NULL` (identificador técnico en mayúsculas, ej. `CASA_CERRADA`)
   - `descripcion VARCHAR(150) NOT NULL` (texto formal contractual)
   - `aplica_a ENUM('CORTE', 'REPOSICION', 'AMBOS') DEFAULT 'AMBOS'`
   - `requiere_foto BOOLEAN DEFAULT TRUE`
   - `activo BOOLEAN DEFAULT TRUE`
   - `created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP`

2. **Catálogo Canónico Inicial (10 causales contractuales):**
   - `CASA_CERRADA`: "Casa cerrada / Sin moradores" (`AMBOS`)
   - `SIN_ACCESO`: "Sin acceso a medidor / Obstáculo físico" (`AMBOS`)
   - `NO_PERMITE`: "Morador opone resistencia / No permite acceso" (`AMBOS`)
   - `DIRECCION_NO_EXISTE`: "Dirección no existe o no corresponde" (`AMBOS`)
   - `PERRO_BRAVO`: "Peligro inminente / Animal bravo" (`AMBOS`)
   - `MEDIDOR_OTRA_CIA`: "Medidor pertenece a otra compañía" (`CORTE`)
   - `YA_CORTADO`: "Servicio ya suspendido con anterioridad" (`CORTE`)
   - `SIN_MEDIDOR`: "Instalación sin medidor físico" (`REPOSICION`)
   - `FUGA_RIESGO`: "Fuga detectada / Riesgo en instalación receptora" (`REPOSICION`)
   - `YA_CONECTADO`: "Servicio ya se encuentra activo / habilitado" (`REPOSICION`)

3. **Extensión de la Tabla `trabajos` y Retrocompatibilidad:**
   - Se añaden las columnas `motivo_fallo_id INT NULL` (con clave foránea a `motivos_fallo`) y `observacion_fallo VARCHAR(255) NULL`.
   - Para mantener retrocompatibilidad total con las consultas, vistas y auditoría existentes, se replica la descripción oficial del motivo en la columna `accion` (`trabajos.accion = motivos_fallo.descripcion`), asignando `resultado = 'FALLIDO'`.

4. **Sincronización Offline-First en Android (Room):**
   - El catálogo se expone vía `GET /api/catalogos/motivos-fallo`.
   - La app Android descarga y almacena el catálogo en su base de datos local SQLite/Room durante el login y al sincronizar la jornada matutina.
   - La interfaz del técnico filtra dinámicamente el selector de motivos según el `tipo` de trabajo (`CORTE` o `REPOSICION`), impidiendo la selección de motivos incongruentes.

5. **Evidencia Obligatoria y Desacoplamiento (WorkManager):**
   - Para registrar un trabajo como `FALLIDO`, la app móvil exige obligatoriamente al menos 1 fotografía (`FACHADA` o `IMPEDIMENTO`) y coordenadas GPS válidas.
   - El resultado operativo con el código de motivo y geolocalización se envía de inmediato vía `POST /api/trabajos/sincronizar-batch`. La fotografía comprimida se almacena localmente y se transmite en segundo plano mediante `WorkManager` a `POST /api/trabajos/:id/evidencias`.

6. **Normalización en Importación de Excel y Regla de Negocio 4:**
   - `excel.service.js` incorpora un diccionario de sinónimos que homologa variantes de texto hacia los códigos canónicos del catálogo.
   - Cualquier acción o texto no reconocido como completado o fallido formal se clasifica estrictamente como `POR_REVISAR` para auditoría manual por la oficina.

7. **Revisita y Reasignación Operativa:**
   - Desde la Web de Oficina, un supervisor puede reabrir un trabajo `FALLIDO` a estado `PENDIENTE` para un segundo intento vespertino con otra cuadrilla, registrando automáticamente el cambio en `historial_cambios`.
