package cl.sistematrabajos.app.model

import com.google.gson.annotations.SerializedName

data class MotivosFalloResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("total") val total: Int,
    @SerializedName("data") val data: List<MotivoFalloDto>
)

data class MotivoFalloDto(
    @SerializedName("id") val id: Int,
    @SerializedName("codigo") val codigo: String,
    @SerializedName("descripcion") val descripcion: String,
    @SerializedName("aplica_a") val aplicaA: String,
    @SerializedName("requiere_foto") val requiereFoto: Boolean,
    @SerializedName("activo") val activo: Boolean
)

data class AsignacionesResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("total") val total: Int,
    @SerializedName("data") val data: List<AsignacionDto>
)

data class AsignacionDto(
    @SerializedName("id") val id: Int,
    @SerializedName("trabajador_id") val trabajadorId: Int?,
    @SerializedName("cuadrilla_id") val cuadrillaId: Int?,
    @SerializedName("cuenta_contrato") val cuentaContrato: String?,
    @SerializedName("aviso") val aviso: String?,
    @SerializedName("tipo") val tipo: String,
    @SerializedName("fecha") val fecha: String?,
    @SerializedName("hora") val hora: String?,
    @SerializedName("direccion") val direccion: String?,
    @SerializedName("localidad") val localidad: String?,
    @SerializedName("medidor") val medidor: String?,
    @SerializedName("coordenada_x") val coordenadaX: String?,
    @SerializedName("coordenada_y") val coordenadaY: String?,
    @SerializedName("accion") val accion: String?,
    @SerializedName("estado_plataforma") val estadoPlataforma: String?,
    @SerializedName("estado_respuesta") val estadoRespuesta: String?,
    @SerializedName("resultado") val resultado: String?,
    @SerializedName("motivo_fallo_id") val motivoFalloId: Int?,
    @SerializedName("observacion_fallo") val observacionFallo: String?,
    @SerializedName("lectura_medidor") val lecturaMedidor: String?,
    @SerializedName("numero_sello") val numeroSello: String?,
    @SerializedName("evidencia_fotografica") val evidenciaFotografica: Boolean?,
    @SerializedName("cuadrilla_nombre") val cuadrillaNombre: String?,
    @SerializedName("cuadrilla_lider_id") val cuadrillaLiderId: Int?,
    @SerializedName("cuadrilla_lider_nombre") val cuadrillaLiderNombre: String?
)

data class SyncBatchRequest(
    @SerializedName("resultados") val resultados: List<ResultadoSyncRequest>
)

data class ResultadoSyncRequest(
    @SerializedName("trabajo_id") val trabajoId: Int,
    @SerializedName("resultado") val resultado: String,
    @SerializedName("lectura_medidor") val lecturaMedidor: String?,
    @SerializedName("numero_sello") val numeroSello: String?,
    @SerializedName("motivo_fallo_id") val motivoFalloId: Int?,
    @SerializedName("observacion_fallo") val observacionFallo: String?,
    @SerializedName("coordenada_x") val coordenadaX: Double?,
    @SerializedName("coordenada_y") val coordenadaY: Double?,
    @SerializedName("fecha_ejecucion") val fechaEjecucion: String?,
    @SerializedName("hora_ejecucion") val horaEjecucion: String?,
    @SerializedName("evidencia_fotografica") val evidenciaFotografica: Boolean? = null
)

data class SyncBatchResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("procesados") val procesados: List<Int>,
    @SerializedName("errores") val errores: List<String>
)
