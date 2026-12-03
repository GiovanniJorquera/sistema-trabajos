package cl.sistematrabajos.app.ui.trabajos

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
class TrabajosViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeSessionStorage(
        trabajadorId: Int? = 10,
        cuadrillaId: Int? = 5
    ) : SessionStorage {
        private val _token = MutableStateFlow<String?>("fake-jwt")
        private val _usuarioNombre = MutableStateFlow<String?>("Juan Pérez")
        private val _cuadrillaNombre = MutableStateFlow<String?>("Cuadrilla Norte")
        private val _trabajadorId = MutableStateFlow(trabajadorId)
        private val _cuadrillaId = MutableStateFlow(cuadrillaId)

        override val tokenFlow: Flow<String?> = _token
        override val usuarioNombreFlow: Flow<String?> = _usuarioNombre
        override val cuadrillaNombreFlow: Flow<String?> = _cuadrillaNombre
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
        ) {
            _token.value = token
            _usuarioNombre.value = usuarioNombre
            _cuadrillaNombre.value = cuadrillaNombre
            _trabajadorId.value = trabajadorId
            _cuadrillaId.value = cuadrillaId
        }

        override suspend fun clearSession() {
            _token.value = null
            _usuarioNombre.value = null
            _cuadrillaNombre.value = null
            _trabajadorId.value = null
            _cuadrillaId.value = null
        }
    }

    private class FakeApiService(private val trabajos: List<Trabajo>) : ApiService {
        var lastVista: String? = null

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
            lastVista = vista
            val filtered = if (tipo.isNullOrBlank()) trabajos else trabajos.filter { it.tipo == tipo }
            return Response.success(TrabajosResponse(success = true, data = filtered, total = filtered.size))
        }

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = Response.success(CierreResponse(true))
    }

    private class FakeCierreQueueStore : CierreQueueStore {
        private val items = MutableStateFlow<List<CierrePendienteEntity>>(emptyList())

        override suspend fun enqueue(cierre: CierrePendienteEntity) {
            items.value = items.value + cierre
        }

        override suspend fun getPendingSync(): List<CierrePendienteEntity> =
            items.value.filter { !it.synced }

        override fun observePendingTrabajoIds(): Flow<List<Int>> =
            items.map { list -> list.filter { !it.synced }.map { it.trabajoId } }

        override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> =
            items.map { list -> list.filter { !it.synced } }

        override suspend fun markAsSynced(clientEventId: String) {
            items.value = items.value.map {
                if (it.clientEventId == clientEventId) it.copy(synced = true) else it
            }
        }

        override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? =
            items.value.find { it.clientEventId == clientEventId }
    }

    private fun crearTrabajo(
        id: Int,
        aviso: String,
        trabajadorId: Int? = null,
        cuadrillaId: Int? = 5,
        esMiRuta: Boolean? = null,
        trabajadorNombre: String? = null
    ) = Trabajo(
        id = id,
        cuentaContrato = "9000$id",
        aviso = aviso,
        fecha = "2026-11-28",
        hora = "09:00",
        tipo = "LECTURA",
        accion = null,
        cuadrillaId = cuadrillaId,
        nombreCuadrilla = "Cuadrilla Norte",
        estadoPlataforma = "ASIGNADO",
        estadoRespuesta = null,
        resultado = "PENDIENTE",
        direccion = "Av. Principal $id",
        localidad = "Concepción",
        medidor = "M-$id",
        trabajadorId = trabajadorId,
        trabajadorNombre = trabajadorNombre,
        esMiRuta = esMiRuta
    )

    @Test
    fun `separa trabajos usando es_mi_ruta del backend en Mi Ruta y Apoyo a Cuadrilla`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, esMiRuta = true),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = null, esMiRuta = true),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 22, esMiRuta = false, trabajadorNombre = "Pedro")
        )
        val api = FakeApiService(lista)
        val session = FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api))

        viewModel.cargarTrabajos()

        assertEquals(listOf(1, 2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(listOf(3), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })
    }

    @Test
    fun `separa trabajos por trabajadorId y cuadrillaId cuando es_mi_ruta viene nulo`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, cuadrillaId = 5, esMiRuta = null),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = null, cuadrillaId = 5, esMiRuta = null),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 99, cuadrillaId = 5, esMiRuta = null)
        )
        val api = FakeApiService(lista)
        val session = FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api))

        viewModel.cargarTrabajos()

        assertEquals(listOf(1, 2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(listOf(3), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })
    }

    @Test
    fun `al encolar cierre offline el trabajo se oculta inmediatamente de la lista pendiente sin requerir red`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, esMiRuta = true),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = 10, esMiRuta = true),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 22, esMiRuta = false)
        )
        val api = FakeApiService(lista)
        val session = FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)
        val queue = FakeCierreQueueStore()
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api), queue)

        viewModel.cargarTrabajos()
        assertEquals(listOf(1, 2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(listOf(3), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })

        // Simular cierre offline de trabajo id=1 y trabajo id=3 sin volver a llamar a la API
        queue.enqueue(
            CierrePendienteEntity(
                clientEventId = "uuid-1",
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
        queue.enqueue(
            CierrePendienteEntity(
                clientEventId = "uuid-3",
                trabajoId = 3,
                cerradoEn = "2026-11-28T15:05:00Z",
                gpsLat = -36.82,
                gpsLng = -73.04,
                indiceConsumo = null,
                indiceOcrSugerido = null,
                corregidoPorTrabajador = false,
                medidorDetectado = "M-3",
                hayDiscrepanciaMedidor = false,
                accion = "CASA CERRADA",
                resultado = "FALLIDO",
                numeroSello = null,
                fotoLocalPath = "/tmp/3.jpg"
            )
        )

        assertEquals(listOf(2), viewModel.trabajos.value.map { it.id })
        assertEquals(listOf(2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(emptyList<Int>(), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })
    }

    @Test
    fun `cargarTrabajos reenvia vistaFiltro al backend`() = runTest {
        val api = FakeApiService(emptyList())
        val session = FakeSessionStorage()
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api))

        viewModel.cargarTrabajos(tipoFiltro = "CORTE", vistaFiltro = "FALLIDAS")

        assertEquals("FALLIDAS", api.lastVista)
    }

    @Test
    fun `vista REALIZADOS muestra completados y cierres locales completados sin enviar vista invalida al backend`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, esMiRuta = true),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = 10, esMiRuta = true).copy(
                resultado = "COMPLETADO",
                accion = "LECTURA EFECTIVA"
            ),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 10, esMiRuta = true).copy(
                resultado = "FALLIDO",
                accion = "CASA CERRADA"
            )
        )
        val api = FakeApiService(lista)
        val queue = FakeCierreQueueStore()
        val viewModel = TrabajosViewModel(
            AuthRepository(api, FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)),
            TrabajosRepository(api),
            queue
        )

        viewModel.cargarTrabajos(vistaFiltro = "REALIZADOS")

        assertEquals(null, api.lastVista)
        assertEquals(listOf(2), viewModel.trabajos.value.map { it.id })

        queue.enqueue(
            CierrePendienteEntity(
                clientEventId = "evt-1",
                trabajoId = 1,
                cerradoEn = "2026-11-28T16:00:00Z",
                gpsLat = -36.82,
                gpsLng = -73.04,
                indiceConsumo = "01234",
                indiceOcrSugerido = "01234",
                corregidoPorTrabajador = false,
                medidorDetectado = "M-1",
                hayDiscrepanciaMedidor = false,
                accion = "LECTURA EFECTIVA",
                resultado = "COMPLETADO",
                numeroSello = null,
                fotoLocalPath = "/tmp/1.jpg"
            )
        )

        assertEquals(listOf(1, 2), viewModel.trabajos.value.map { it.id })
        assertEquals("COMPLETADO", viewModel.trabajos.value.first { it.id == 1 }.resultado)
    }
}
