package cl.sistematrabajos.app.model

import com.google.gson.annotations.SerializedName

data class Trabajo(
    @SerializedName("id") val id: Int,
    @SerializedName("cuenta_contrato") val cuentaContrato: String,
    @SerializedName("aviso") val aviso: String,
    @SerializedName("fecha") val fecha: String?,
    @SerializedName("hora") val hora: String?,
    @SerializedName("tipo") val tipo: String, // CORTE o REPOSICION
    @SerializedName("accion") val accion: String?,
    @SerializedName("cuadrilla_id") val cuadrillaId: Int?,
    @SerializedName("nombre_cuadrilla") val nombreCuadrilla: String?,
    @SerializedName("estado_plataforma") val estadoPlataforma: String?,
    @SerializedName("estado_respuesta") val estadoRespuesta: String?,
    @SerializedName("resultado") val resultado: String?,
    @SerializedName("direccion") val direccion: String? = null,
    @SerializedName("localidad") val localidad: String? = null,
    @SerializedName("medidor") val medidor: String? = null,
    @SerializedName("coordenada_x") val coordenadaX: String? = null,
    @SerializedName("coordenada_y") val coordenadaY: String? = null,
    @SerializedName("motivo_fallo_id") val motivoFalloId: Int? = null,
    @SerializedName("observacion_fallo") val observacionFallo: String? = null,
    @SerializedName("lectura_medidor") val lecturaMedidor: String? = null,
    @SerializedName("numero_sello") val numeroSello: String? = null,
    @SerializedName("estado_sync") val estadoSync: String = "SINCRONIZADO"
)

data class TrabajosResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("data") val data: List<Trabajo>,
    @SerializedName("total") val total: Int?
)

data class HealthResponse(
    @SerializedName("status") val status: String,
    @SerializedName("message") val message: String?
)
