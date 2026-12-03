package cl.sistematrabajos.app.model

import com.google.gson.annotations.SerializedName

data class Trabajo(
    @SerializedName("id") val id: Int,
    @SerializedName("cuenta_contrato") val cuentaContrato: String,
    @SerializedName("aviso") val aviso: String,
    @SerializedName("fecha") val fecha: String,
    @SerializedName("hora") val hora: String?,
    @SerializedName("tipo") val tipo: String, // CORTE, REPOSICION o LECTURA
    @SerializedName("accion") val accion: String?,
    @SerializedName("cuadrilla_id") val cuadrillaId: Int?,
    @SerializedName(value = "cuadrilla_nombre", alternate = ["nombre_cuadrilla"]) val nombreCuadrilla: String?,
    @SerializedName("estado_plataforma") val estadoPlataforma: String?,
    @SerializedName("estado_respuesta") val estadoRespuesta: String?,
    @SerializedName("resultado") val resultado: String?,
    @SerializedName("direccion") val direccion: String? = null,
    @SerializedName("localidad") val localidad: String? = null,
    @SerializedName("medidor") val medidor: String? = null,
    @SerializedName("trabajador_id") val trabajadorId: Int? = null,
    @SerializedName("trabajador_nombre") val trabajadorNombre: String? = null,
    @SerializedName("es_mi_ruta") val esMiRuta: Boolean? = null
)

data class ConteosTrabajos(
    @SerializedName("PENDIENTES") val pendientes: Int = 0,
    @SerializedName("CORTE") val corte: Int = 0,
    @SerializedName("REPOSICION") val reposicion: Int = 0,
    @SerializedName("FALLIDAS") val fallidas: Int = 0
)

data class TrabajosResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("data") val data: List<Trabajo>,
    @SerializedName("total") val total: Int?,
    @SerializedName("conteos") val conteos: ConteosTrabajos? = null
)

data class HealthResponse(
    @SerializedName("status") val status: String,
    @SerializedName("message") val message: String?
)

data class CierreResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("client_event_id") val clientEventId: String? = null,
    @SerializedName("idempotente") val idempotente: Boolean? = null,
    @SerializedName("trabajo_id") val trabajoId: Int? = null,
    @SerializedName("lectura_ocr_id") val lecturaOcrId: Int? = null,
    @SerializedName("foto_url") val fotoUrl: String? = null,
    @SerializedName("message") val message: String? = null
)
