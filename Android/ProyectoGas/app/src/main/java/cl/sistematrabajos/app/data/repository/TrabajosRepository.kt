package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.data.local.EmptyTrabajoCacheStore
import cl.sistematrabajos.app.data.local.TrabajoCacheStore
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.CancellationException

class TrabajosRepository(
    private val apiService: ApiService,
    private val cacheStore: TrabajoCacheStore = EmptyTrabajoCacheStore,
    private val isCurrentSession: suspend () -> Boolean = { true }
) {

    private val cacheLock = Any()
    private val cachedTrabajos = LinkedHashMap<Int, Trabajo>()

    suspend fun getTrabajos(
        tipo: String? = null,
        vista: String? = null,
        limit: Int? = null
    ): NetworkResult<List<Trabajo>> {
        if (!isCurrentSession()) return NetworkResult.Unauthorized
        return try {
            val response = apiService.getTrabajos(tipo = tipo, vista = vista, limit = limit)
            if (!isCurrentSession()) return NetworkResult.Unauthorized
            if (response.isSuccessful) {
                val body = response.body()
                if (body != null && body.success) {
                    synchronized(cacheLock) {
                        if (tipo == null && vista == null) {
                            cachedTrabajos.clear()
                        }
                        body.data.forEach { cachedTrabajos[it.id] = it }
                    }
                    if (tipo == null && vista == null) {
                        cacheStore.replaceAll(body.data)
                    } else {
                        cacheStore.upsertAll(body.data)
                    }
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
        } catch (e: CancellationException) {
            throw e
        } catch (_: Exception) {
            if (!isCurrentSession()) return NetworkResult.Unauthorized
            if (cacheStore.hasCache()) {
                val offlineData = cacheStore.getTrabajos(tipo = tipo, vista = vista)
                synchronized(cacheLock) {
                    offlineData.forEach { cachedTrabajos[it.id] = it }
                }
                NetworkResult.Success(offlineData)
            } else {
                NetworkResult.NetworkError
            }
        }
    }

    suspend fun getTrabajoById(trabajoId: Int): NetworkResult<Trabajo> {
        if (!isCurrentSession()) return NetworkResult.Unauthorized
        synchronized(cacheLock) {
            cachedTrabajos[trabajoId]?.let { return NetworkResult.Success(it) }
        }
        cacheStore.getById(trabajoId)?.let { cached ->
            synchronized(cacheLock) { cachedTrabajos[trabajoId] = cached }
            return NetworkResult.Success(cached)
        }
        return when (val result = getTrabajos(limit = 1000)) {
            is NetworkResult.Success -> {
                val encontrado = result.data.find { it.id == trabajoId }
                if (encontrado != null) {
                    NetworkResult.Success(encontrado)
                } else {
                    NetworkResult.Error("No se encontró el trabajo solicitado")
                }
            }
            is NetworkResult.Error -> result
            is NetworkResult.Unauthorized -> NetworkResult.Unauthorized
            is NetworkResult.NetworkError -> NetworkResult.NetworkError
            is NetworkResult.Loading -> NetworkResult.Loading
        }
    }

    suspend fun marcarCerradoLocalmente(
        trabajoId: Int,
        accion: String,
        resultado: String
    ) {
        synchronized(cacheLock) {
            cachedTrabajos[trabajoId]?.let { current ->
                cachedTrabajos[trabajoId] = current.copy(
                    accion = accion,
                    resultado = resultado
                )
            }
        }
        cacheStore.updateClosureStatus(trabajoId, accion, resultado)
    }
}
