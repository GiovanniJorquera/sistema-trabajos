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
                    tokenManager.saveSession(
                        token = body.token,
                        usuarioId = body.usuario.id,
                        usuarioNombre = body.usuario.nombre,
                        cuadrillaNombre = body.usuario.nombreCuadrilla ?: "Sin cuadrilla"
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

    suspend fun logout() {
        tokenManager.clearSession()
    }
}
