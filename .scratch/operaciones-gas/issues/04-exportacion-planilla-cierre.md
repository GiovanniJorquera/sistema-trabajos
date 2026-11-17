# Formato y Generación de Planilla Excel de Cierre Diario

Type: task
Status: resolved
Blocked by: 

## Question

¿Qué estructura de columnas y mapeo de campos debe tener el archivo Excel generado al final del día por la Web de Oficina para ser enviado a la empresa distribuidora de gas, garantizando que incluya la fecha/hora de ejecución, cuadrilla, estado final normalizado y observaciones de respaldo?

## Answer

Se ha implementado de extremo a extremo la generación y exportación de la planilla oficial de cierre diario conciliando los datos de la distribuidora con la rendición operativa de terreno.

### 1. Estructura Canónica de 19 Columnas Contractuales
El archivo `.xlsx` generado contiene la hoja `CIERRE_DIARIO` con las siguientes columnas estándar:
1. `TIPO_ORDEN`: `CORTE`, `REPOSICION` o `LECTURA`.
2. `AVISO`: Identificador único de orden provisto por la distribuidora.
3. `CUENTA_CONTRATO`: Identificador de cuenta de servicio del cliente.
4. `DIRECCION`: Domicilio del servicio.
5. `COMUNA`: Comuna o localidad urbana/rural.
6. `FECHA_EJECUCION`: Fecha real de visita en terreno (`YYYY-MM-DD`).
7. `HORA_EJECUCION`: Hora de ejecución (`HH:mm:ss`).
8. `CUADRILLA`: Nombre o código de la cuadrilla asignada.
9. `LIDER_CUADRILLA`: Nombre del Jefe de Cuadrilla responsable.
10. `MEDIDOR`: Número de serie del medidor del servicio.
11. `LECTURA_TERRENO`: Lectura capturada en terreno (en reposiciones o lecturas de corte).
12. `NUMERO_SELLO`: Dispositivo de seguridad instalado en cortes efectivos.
13. `ESTADO_FINAL`: `COMPLETADO`, `FALLIDO`, `PENDIENTE` o `POR_REVISAR`.
14. `ACCION_EJECUTADA`: Descripción contractual oficial.
15. `CODIGO_FALLO`: Código normalizado del motivo de fallo (ej. `CASA_CERRADA`, `SIN_ACCESO`).
16. `DESCRIPCION_FALLO`: Glosa contractual formal del motivo.
17. `OBSERVACIONES`: Comentarios adicionales y notas de impedimento ingresadas por el técnico.
18. `LATITUD_GPS`: Coordenada geográfica de terreno al momento del cierre.
19. `LONGITUD_GPS`: Coordenada geográfica de terreno al momento del cierre.
20. `EVIDENCIA_FOTOGRAFICA`: Indicador booleano (`SI` / `NO`) de respaldo gráfico en el sistema.

### 2. Backend y Base de Datos
- **Migración 008 (`008_add_motivos_fallo_and_cierre_fields.js`)**:
  - Creación de tabla `motivos_fallo` con seed de 10 causales contractuales (ADR 0003).
  - Columnas añadidas a `trabajos`: `motivo_fallo_id` (FK), `observacion_fallo`, `lectura_medidor`, `numero_sello`, `evidencia_fotografica`.
- **Servicio Excel (`excel.service.js`)**:
  - Función `generarExcelCierre(registros, opciones)` que ensambla el libro binario con anchos de columna ajustados.
- **Repositorio (`trabajo.repository.js`)**:
  - Método `obtenerParaCierreDiario({ fecha, tipo, alcance, cuadrilla_id })` uniendo trabajos con cuadrillas, líderes y motivos de fallo.
- **Ruta y Controlador (`/api/trabajos/exportar-cierre`)**:
  - `GET /api/trabajos/exportar-cierre` protegido por token JWT (roles `ADMIN`, `OFICINA`, `CONTADOR`) retornando `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`.
- **Pruebas Automatizadas (`tests/excel-cierre.test.js`)**:
  - Test unitario validando la generación del buffer, nombre de hoja, integridad de las 19 columnas y datos de corte/reposición.

### 3. Interfaz Web de Oficina (Apple HIG 2026)
- **Acceso Directo**: Botón Liquid Glass en la cabecera del tablero (`📄 Exportar Planilla de Cierre (.xlsx)` con badge de `19 Col.`).
- **Modal Sheet de Cierre con Fusión Bento + Analytics & Muestras**:
  - Parámetros Inset Grouped: Selector de fecha con atajos de 1 toque ("Hoy" / "Ayer") y selector de alcance (`Solo Gestionados` vs `Jornada Completa`).
  - **Tarjeta Bento 1 (Efectividad)**: Medidor visual de tasa de efectividad de visitas en terreno con desglose numérico de completados, fallidos y pendientes.
  - **Tarjeta Bento 2 (Top Motivos)**: Muestra contractual de los fallidos más frecuentes de la fecha (`CASA_CERRADA`, `SIN_ACCESO`, `NO_PERMITE`).
  - **Tarjeta Bento 3 (Empaquetado)**: Resumen del volumen de filas y columnas incluidas.
  - **Descarga Directa**: Botón `Descargar Planilla Oficial (.xlsx)` conectado al endpoint backend mediante `Blob`, disparando la descarga física del archivo en el navegador con toast de notificación de éxito.
