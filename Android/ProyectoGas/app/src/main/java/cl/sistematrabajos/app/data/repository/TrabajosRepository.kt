package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult

class TrabajosRepository(private val apiService: ApiService) {

    suspend fun getTrabajos(tipo: String? = null, estado: String? = null): NetworkResult<List<Trabajo>> {
        return try {
            val response = apiService.getTrabajos(tipo, estado)
            if (response.isSuccessful) {
                val body = response.body()
                if (body != null && body.success) {
                    NetworkResult.Success(body.data)
                } else {
                    NetworkResult.Error("No se pudieron cargar los trabajos")
                }
            } else {
                when (response.code()) {
                    401 -> NetworkResult.Unauthorized
                    else -> NetworkResult.Error("Error del servidor (${response.code()})", response.code())
                }
            }
        } catch (e: Exception) {
            NetworkResult.NetworkError
        }
    }
}
