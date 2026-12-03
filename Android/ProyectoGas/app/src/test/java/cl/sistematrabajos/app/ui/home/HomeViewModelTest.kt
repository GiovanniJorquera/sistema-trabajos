package cl.sistematrabajos.app.ui.home

import cl.sistematrabajos.app.MainDispatcherRule
import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.SessionStorage
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.runTest
import okhttp3.MultipartBody
import okhttp3.RequestBody
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class HomeViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeSessionStorage(
        cuadrillaNombre: String? = "Cuadrilla #5",
        cuadrillaId: Int? = 5
    ) : SessionStorage {
        private val _token = MutableStateFlow<String?>("jwt")
        private val _usuario = MutableStateFlow<String?>("Juan")
        private val _cuadrilla = MutableStateFlow(cuadrillaNombre)
        private val _trabajadorId = MutableStateFlow<Int?>(10)
        private val _cuadrillaId = MutableStateFlow(cuadrillaId)

        override val tokenFlow: Flow<String?> = _token
        override val usuarioNombreFlow: Flow<String?> = _usuario
        override val cuadrillaNombreFlow: Flow<String?> = _cuadrilla
        override val trabajadorIdFlow: Flow<Int?> = _trabajadorId
        override val cuadrillaIdFlow: Flow<Int?> = _cuadrillaId

        override suspend fun saveSession(
            token: String,
            usuarioNombre: String,
            cuadrillaNombre: String,
            trabajadorId: Int?,
            cuadrillaId: Int?,
            owner: String,
            rol: String
        ) = Unit

        override suspend fun clearSession() = Unit
    }

    private class FakeApiService(private val trabajos: List<Trabajo>) : ApiService {
        override suspend fun checkHealth(): Response<HealthResponse> =
            Response.success(HealthResponse("ok", null))

        override suspend fun login(request: LoginRequest): Response<LoginResponse> =
            Response.success(LoginResponse(false, null, null, null))

        override suspend fun getTrabajos(
            tipo: String?,
            vista: String?,
            limit: Int?,
            offset: Int?
        ): Response<TrabajosResponse> =
            Response.success(TrabajosResponse(true, trabajos, trabajos.size))

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = Response.success(CierreResponse(true))
    }

    private class InMemoryQueueStore : CierreQueueStore {
        private val items = MutableStateFlow<List<CierrePendienteEntity>>(emptyList())
        override suspend fun enqueue(cierre: CierrePendienteEntity) {
            items.value = items.value + cierre
        }
        override suspend fun getPendingSync(): List<CierrePendienteEntity> = items.value.filter { !it.synced }
        override fun observePendingTrabajoIds(): Flow<List<Int>> =
            items.map { list -> list.filter { !it.synced }.map { it.trabajoId } }
        override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> =
            items.map { list -> list.filter { !it.synced } }
        override suspend fun markAsSynced(clientEventId: String) = Unit
        override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? = null
    }

    private fun crearTrabajo(id: Int, tipo: String, resultado: String?, cuadrillaNombre: String? = "Cuadrilla Norte") =
        Trabajo(
            id = id,
            cuentaContrato = "900$id",
            aviso = "AV-$id",
            fecha = "2026-11-28",
            hora = "09:00",
            tipo = tipo,
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = cuadrillaNombre,
            estadoPlataforma = "ASIGNADO",
            estadoRespuesta = null,
            resultado = resultado
        )

    @Test
    fun `calcula pendientes, fallidas y nombre real de cuadrilla descontando cierres offline en cola`() = runTest {
        val lista = listOf(
            crearTrabajo(1, "LECTURA", "PENDIENTE"),
            crearTrabajo(2, "CORTE", "POR_REVISAR"),
            crearTrabajo(3, "REPOSICION", "COMPLETADO"),
            crearTrabajo(4, "CORTE", "FALLIDO"),
            crearTrabajo(5, "LECTURA", "FALLIDO")
        )
        val queue = InMemoryQueueStore()
        val api = FakeApiService(lista)
        val vm = HomeViewModel(
            AuthRepository(api, FakeSessionStorage()),
            TrabajosRepository(api),
            queue
        )

        assertEquals(listOf(1, 2), vm.trabajosPendientes.value.map { it.id })
        assertEquals(1, vm.realizadosCount.value)
        assertEquals(2, vm.fallidasCount.value)
        assertEquals("Cuadrilla Norte", vm.cuadrillaNombre.value)
        assertEquals(0, vm.cierresPendientesSyncCount.value)

        queue.enqueue(
            CierrePendienteEntity(
                clientEventId = "evt-1",
                trabajoId = 1,
                cerradoEn = "2026-11-28T15:00:00Z",
                gpsLat = -36.82,
                gpsLng = -73.04,
                indiceConsumo = "04521",
                indiceOcrSugerido = "04521",
                corregidoPorTrabajador = false,
                medidorDetectado = "M-1",
                hayDiscrepanciaMedidor = false,
                accion = "LECTURA EFECTIVA",
                resultado = "COMPLETADO",
                numeroSello = null,
                fotoLocalPath = "/tmp/1.jpg"
            )
        )

        assertEquals(listOf(2), vm.trabajosPendientes.value.map { it.id })
        assertEquals(2, vm.realizadosCount.value)
        assertEquals(1, vm.cierresPendientesSyncCount.value)
    }
}
