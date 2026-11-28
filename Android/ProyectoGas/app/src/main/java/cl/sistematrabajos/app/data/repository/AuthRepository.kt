package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.BuildConfig
import cl.sistematrabajos.app.data.local.SessionStorage
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.Flow

class AuthRepository(
    private val apiService: ApiService,
    private val tokenManager: SessionStorage
) {
    val tokenFlow: Flow<String?> = tokenManager.tokenFlow
    val usuarioNombreFlow: Flow<String?> = tokenManager.usuarioNombreFlow
    val cuadrillaNombreFlow: Flow<String?> = tokenManager.cuadrillaNombreFlow
    val trabajadorIdFlow: Flow<Int?> = tokenManager.trabajadorIdFlow
    val cuadrillaIdFlow: Flow<Int?> = tokenManager.cuadrillaIdFlow

    suspend fun login(nombreUsuario: String, password: String): NetworkResult<Boolean> {
        return try {
            val response = apiService.login(LoginRequest(nombreUsuario, password))
            if (response.isSuccessful) {
                val body = response.body()
                if (body != null && body.success && body.token != null && body.usuario != null) {
                    tokenManager.saveSession(
                        token = body.token,
                        usuarioNombre = body.usuario.nombre,
                        cuadrillaNombre = body.usuario.nombreCuadrilla
                            ?: body.usuario.cuadrillaId?.let { "Cuadrilla #$it" }
                            ?: "Sin cuadrilla",
                        trabajadorId = body.usuario.trabajadorId,
                        cuadrillaId = body.usuario.cuadrillaId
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

    suspend fun loginDemo(): NetworkResult<Boolean> {
        if (!BuildConfig.DEBUG) {
            return NetworkResult.Error("Modo demo disponible solo en compilación debug")
        }
        tokenManager.saveSession(
            token = DEMO_OFFLINE_TOKEN,
            usuarioNombre = "Juan Pérez (Demo)",
            cuadrillaNombre = "Cuadrilla Norte",
            trabajadorId = 10,
            cuadrillaId = 5
        )
        return NetworkResult.Success(true)
    }

    suspend fun logout() {
        tokenManager.clearSession()
    }

    companion object {
        const val DEMO_OFFLINE_TOKEN = "demo-offline-token"
    }
}
