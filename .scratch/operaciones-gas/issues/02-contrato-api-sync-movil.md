# Contrato de API para Sincronización Móvil Android

Type: research
Status: resolved
Blocked by: 

## Question

¿Qué endpoints y estructura de payload requiere la aplicación móvil Android (`Android/ProyectoGas`) para:
1. Consultar únicamente los trabajos asignados al trabajador/cuadrilla autenticada para la jornada actual.
2. Reportar la resolución de un trabajo (`COMPLETADO` con medidor/sello o `FALLIDO` con código de motivo), capturando latitud, longitud y timestamp?

## Answer

Se establece el contrato formal acordado para la sincronización móvil offline-first (ADR 0002):

### 1. Consulta de Jornada de Cuadrilla
- **Endpoint**: `GET /api/trabajos/mis-asignaciones`
- **Query Params**: `fecha` (opcional, formato `YYYY-MM-DD`, por defecto `CURDATE()`).
- **Autenticación**: Header `Authorization: Bearer <jwt>` con rol `TRABAJADOR`.
- **Lógica Backend**: Identifica al `trabajador_id` del token, busca su `cuadrilla_id` en `trabajadores` y retorna los trabajos donde `t.cuadrilla_id = ? AND t.fecha = ?`.
- **Payload Respuesta**:
  ```json
  {
    "success": true,
    "total": 12,
    "cuadrilla": { "id": 3, "nombre": "Cuadrilla Norte 1" },
    "data": [
      {
        "id": 105,
        "aviso": "2004561",
        "cuenta_contrato": "9012458",
        "tipo": "CORTE",
        "direccion": "Av. Las Condes 1234",
        "localidad": "Las Condes",
        "medidor": "123456",
        "coordenada_x": "-70.6512",
        "coordenada_y": "-33.4372",
        "estado_plataforma": "ASIGNADO",
        "resultado": "PENDIENTE",
        "hora": "09:30"
      }
    ]
  }
  ```

### 2. Sincronización en Lote de Resultados (Offline-First)
- **Endpoint**: `POST /api/trabajos/sincronizar-batch`
- **Autenticación**: Header `Authorization: Bearer <jwt>` (rol `TRABAJADOR`).
- **Payload Solicitud**:
  ```json
  {
    "resultados": [
      {
        "trabajo_id": 105,
        "resultado": "COMPLETADO",
        "lectura_medidor": "45892",
        "numero_sello": "S-9921",
        "motivo_fallo": null,
        "latitud": -33.4375,
        "longitud": -70.6510,
        "timestamp_terreno": "2026-11-16T15:30:00Z"
      },
      {
        "trabajo_id": 106,
        "resultado": "FALLIDO",
        "motivo_fallo": "CASA_CERRADA",
        "lectura_medidor": null,
        "numero_sello": null,
        "latitud": -33.4380,
        "longitud": -70.6515,
        "timestamp_terreno": "2026-11-16T15:45:00Z"
      }
    ]
  }
  ```
- **Payload Respuesta**:
  ```json
  {
    "success": true,
    "procesados": [105, 106],
    "errores": []
  }
  ```

### 3. Carga Desacoplada de Evidencias Fotográficas
- **Endpoint**: `POST /api/trabajos/:id/evidencias`
- **Content-Type**: `multipart/form-data`
- **Campos**: `tipo_evidencia` (`MEDIDOR`, `SELLO`, `FACHADA`), archivo binario `foto` (comprimido en cliente a ~300-500 KB), `latitud`, `longitud`, `timestamp`.
- **Auditoría**: Se ejecuta la **Auditoría IA** en el backend para validar la evidencia y certificar consistencia técnica.
