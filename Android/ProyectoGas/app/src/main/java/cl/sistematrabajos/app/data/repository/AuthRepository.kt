package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.Flow

class AuthRepository(
    private val apiService: ApiService,
    private val tokenManager: TokenManager
) {
    val tokenFlow: Flow<String?> = tokenManager.tokenFlow
    val usuarioNombreFlow: Flow<String?> = tokenManager.usuarioNombreFlow
    val cuadrillaNombreFlow: Flow<String?> = tokenManager.cuadrillaNombreFlow

    suspend fun login(nombreUsuario: String, password: String): NetworkResult<Boolean> {
        return try {
            val response = apiService.login(LoginRequest(nombreUsuario, password))
            if (response.isSuccessful) {
                val body = response.body()
                if (body != null && body.success && body.token != null && body.usuario != null) {
                    val nombreCuadrillaFinal = when {
                        !body.usuario.nombreCuadrilla.isNullOrBlank() -> body.usuario.nombreCuadrilla
                        body.usuario.cuadrillaId == 1 -> "Cuadrilla 1 (Jose Basualto)"
                        body.usuario.cuadrillaId == 2 -> "Cuadrilla 2 (Maria Pezo)"
                        body.usuario.cuadrillaId != null -> "Cuadrilla #${body.usuario.cuadrillaId}"
                        else -> "Sin cuadrilla"
                    }

                    tokenManager.saveSession(
                        token = body.token,
                        usuarioNombre = body.usuario.nombre,
                        cuadrillaNombre = nombreCuadrillaFinal
                    )
                    NetworkResult.Success(true)
                } else {
                    NetworkResult.Error(body?.message ?: "Error de autenticación")
                }
            } else {
                when (response.code()) {
                    401 -> NetworkResult.Error("Credenciales incorrectas", 401)
                    else -> NetworkResult.Error("Error del servidor (${response.code()})", response.code())
                }
            }
        } catch (e: Exception) {
            NetworkResult.NetworkError
        }
    }

    suspend fun updateCuadrillaNombre(nombre: String) {
        tokenManager.updateCuadrillaNombre(nombre)
    }

    suspend fun logout() {
        tokenManager.clearSession()
    }
}
