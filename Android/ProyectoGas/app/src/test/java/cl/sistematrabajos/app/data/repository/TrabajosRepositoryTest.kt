package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.data.local.RoomTrabajoCacheStore
import cl.sistematrabajos.app.data.local.TrabajoCacheStore
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.test.runTest
import okhttp3.MultipartBody
import okhttp3.RequestBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.Response
import java.io.IOException

class TrabajosRepositoryTest {

    private class FakeCacheStore : TrabajoCacheStore {
        private val items = linkedMapOf<Int, Trabajo>()

        override suspend fun replaceAll(trabajos: List<Trabajo>) {
            items.clear()
            trabajos.forEach { items[it.id] = it }
        }

        override suspend fun upsertAll(trabajos: List<Trabajo>) {
            trabajos.forEach { items[it.id] = it }
        }

        override suspend fun getTrabajos(tipo: String?, vista: String?): List<Trabajo> =
            RoomTrabajoCacheStore.filterTrabajos(items.values.toList(), tipo, vista)

        override suspend fun getById(id: Int): Trabajo? = items[id]

        override suspend fun hasCache(): Boolean = items.isNotEmpty()

        override suspend fun updateClosureStatus(id: Int, accion: String, resultado: String) {
            items[id]?.let { items[id] = it.copy(accion = accion, resultado = resultado) }
        }
    }

    private class FakeTrabajosApi(
        private val onGetTrabajos: suspend (String?, String?, Int?) -> Response<TrabajosResponse>
    ) : ApiService {
        var calls = 0

        override suspend fun checkHealth(): Response<HealthResponse> =
            Response.success(HealthResponse("ok", null))

        override suspend fun login(request: LoginRequest): Response<LoginResponse> =
            Response.success(LoginResponse(false, null, null, null))

        override suspend fun getTrabajos(
            tipo: String?,
            vista: String?,
            limit: Int?,
            offset: Int?
        ): Response<TrabajosResponse> {
            calls++
            return onGetTrabajos(tipo, vista, limit)
        }

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = Response.success(CierreResponse(true))
    }

    private fun crearTrabajo(id: Int, tipo: String, resultado: String) = Trabajo(
        id = id,
        cuentaContrato = "900$id",
        aviso = "AV-$id",
        fecha = "2026-11-28",
        hora = "09:00",
        tipo = tipo,
        accion = null,
        cuadrillaId = 5,
        nombreCuadrilla = "Cuadrilla Norte",
        estadoPlataforma = "ASIGNADO",
        estadoRespuesta = null,
        resultado = resultado
    )

    @Test
    fun `al fallar red despues de sincronizar devuelve trabajos filtrados desde cache local`() = runTest {
        val cache = FakeCacheStore()
        var failNetwork = false
        val api = FakeTrabajosApi { _, _, _ ->
            if (failNetwork) throw IOException("offline")
            Response.success(
                TrabajosResponse(
                    success = true,
                    data = listOf(
                        crearTrabajo(1, "LECTURA", "PENDIENTE"),
                        crearTrabajo(2, "CORTE", "FALLIDO"),
                        crearTrabajo(3, "CORTE", "COMPLETADO")
                    ),
                    total = 3
                )
            )
        }
        val repo = TrabajosRepository(api, cache)

        val online = repo.getTrabajos()
        assertTrue(online is NetworkResult.Success)
        assertEquals(3, (online as NetworkResult.Success).data.size)

        failNetwork = true
        val offlinePendientes = repo.getTrabajos(tipo = "LECTURA", vista = "PENDIENTES")
        assertTrue(offlinePendientes is NetworkResult.Success)
        assertEquals(listOf(1), (offlinePendientes as NetworkResult.Success).data.map { it.id })

        val offlineFallidas = repo.getTrabajos(vista = "FALLIDAS")
        assertEquals(listOf(2), (offlineFallidas as NetworkResult.Success).data.map { it.id })

        val offlineRealizados = repo.getTrabajos(vista = "REALIZADOS")
        assertEquals(listOf(3), (offlineRealizados as NetworkResult.Success).data.map { it.id })

        repo.marcarCerradoLocalmente(1, "LECTURA EFECTIVA", "COMPLETADO")
        val trasCierreLocal = repo.getTrabajos(vista = "REALIZADOS")
        assertEquals(listOf(1, 3), (trasCierreLocal as NetworkResult.Success).data.map { it.id })
    }

    @Test
    fun `al fallar red con cache vacia devuelve NetworkError`() = runTest {
        val repo = TrabajosRepository(
            FakeTrabajosApi { _, _, _ -> throw IOException("offline") },
            FakeCacheStore()
        )

        assertEquals(NetworkResult.NetworkError, repo.getTrabajos())
    }

    @Test
    fun `getTrabajoById resuelve desde cache persistente sin invocar red`() = runTest {
        val cache = FakeCacheStore().apply {
            replaceAll(listOf(crearTrabajo(77, "LECTURA", "PENDIENTE")))
        }
        val api = FakeTrabajosApi { _, _, _ ->
            throw AssertionError("No debía llamar a la red si existe en cache")
        }
        val repo = TrabajosRepository(api, cache)

        val result = repo.getTrabajoById(77)

        assertTrue(result is NetworkResult.Success)
        assertEquals(77, (result as NetworkResult.Success).data.id)
        assertEquals(0, api.calls)
    }
}
