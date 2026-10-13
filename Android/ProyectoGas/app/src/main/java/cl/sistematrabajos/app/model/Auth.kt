package cl.sistematrabajos.app.model

import com.google.gson.annotations.SerializedName

data class LoginRequest(
    @SerializedName("nombre_usuario") val nombreUsuario: String,
    @SerializedName("password") val password: String
)

data class LoginResponse(
    @SerializedName("success") val success: Boolean,
    @SerializedName("message") val message: String?,
    @SerializedName("token") val token: String?,
    @SerializedName("usuario") val usuario: UsuarioResponse?
)

data class UsuarioResponse(
    @SerializedName("id") val id: Int,
    @SerializedName("nombre") val nombre: String,
    @SerializedName("rol") val rol: String,
    @SerializedName("cuadrilla_id") val cuadrillaId: Int?,
    @SerializedName("nombre_cuadrilla") val nombreCuadrilla: String?
)
