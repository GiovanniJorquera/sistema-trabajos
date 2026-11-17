package cl.sistematrabajos.app.model

import com.google.gson.annotations.SerializedName

data class MisAsignacionesResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("total") val total: Int,
    @SerializedName("cuadrilla") val cuadrilla: CuadrillaInfo?,
    @SerializedName("data") val data: List<Trabajo>
)

data class CuadrillaInfo(
    @SerializedName("id") val id: Int,
    @SerializedName("nombre") val nombre: String,
    @SerializedName("codigo") val codigo: String? = null
)

data class BatchSyncRequest(
    @SerializedName("resultados") val resultados: List<ResultadoSyncItem>
)

data class ResultadoSyncItem(
    @SerializedName("trabajo_id") val trabajoId: Int,
    @SerializedName("resultado") val resultado: String, // "COMPLETADO" o "FALLIDO"
    @SerializedName("lectura_medidor") val lecturaMedidor: String? = null,
    @SerializedName("numero_sello") val numeroSello: String? = null,
    @SerializedName("motivo_fallo") val motivoFallo: String? = null,
    @SerializedName("observacion_fallo") val observacionFallo: String? = null,
    @SerializedName("latitud") val latitud: Double? = null,
    @SerializedName("longitud") val longitud: Double? = null,
    @SerializedName("timestamp_terreno") val timestampTerreno: String? = null
)

data class BatchSyncResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("procesados") val procesados: List<Int> = emptyList(),
    @SerializedName("errores") val errores: List<BatchSyncError> = emptyList()
)

data class BatchSyncError(
    @SerializedName("trabajo_id") val trabajoId: Int?,
    @SerializedName("error") val error: String
)

data class MotivosFalloResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("total") val total: Int,
    @SerializedName("data") val data: List<MotivoFalloDto>
)

data class MotivoFalloDto(
    @SerializedName("id") val id: Int,
    @SerializedName("codigo") val codigo: String,
    @SerializedName("descripcion") val descripcion: String,
    @SerializedName("aplica_a") val aplicaA: String, // "CORTE", "REPOSICION", "AMBOS"
    @SerializedName("requiere_foto") val requiereFoto: Boolean,
    @SerializedName("activo") val activo: Boolean
)

data class EvidenciaResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("message") val message: String?,
    @SerializedName("evidencia_id") val evidenciaId: Int?
)
