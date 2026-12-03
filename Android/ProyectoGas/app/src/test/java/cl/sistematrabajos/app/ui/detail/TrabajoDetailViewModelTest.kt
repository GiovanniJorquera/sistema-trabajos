package cl.sistematrabajos.app.ui.detail

import cl.sistematrabajos.app.MainDispatcherRule
import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.location.GpsCoordinates
import cl.sistematrabajos.app.location.GpsFailure
import cl.sistematrabajos.app.location.LocationCapture
import cl.sistematrabajos.app.location.LocationProvider
import cl.sistematrabajos.app.media.PhotoCompressor
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.sync.SyncScheduler
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.runTest
import okhttp3.MultipartBody
import okhttp3.RequestBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class TrabajoDetailViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeApiService(private val trabajo: Trabajo) : ApiService {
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
            Response.success(TrabajosResponse(true, listOf(trabajo), 1))

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = Response.success(CierreResponse(true))
    }

    private class InMemoryQueueStore : CierreQueueStore {
        val items = MutableStateFlow<List<CierrePendienteEntity>>(emptyList())

        override suspend fun enqueue(cierre: CierrePendienteEntity) {
            items.value = items.value.filterNot { it.clientEventId == cierre.clientEventId } + cierre
        }

        override suspend fun getPendingSync(): List<CierrePendienteEntity> =
            items.value.filter { !it.synced }

        override fun observePendingTrabajoIds(): Flow<List<Int>> =
            items.map { list -> list.filter { !it.synced }.map { it.trabajoId } }

        override suspend fun markAsSynced(clientEventId: String) {
            items.value = items.value.map {
                if (it.clientEventId == clientEventId) it.copy(synced = true) else it
            }
        }

        override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? =
            items.value.find { it.clientEventId == clientEventId }
    }

    private class FakeSyncScheduler : SyncScheduler {
        var scheduledCount = 0
        override fun scheduleSync() {
            scheduledCount++
        }
    }

    private fun crearTrabajo(
        id: Int = 1,
        tipo: String = "LECTURA",
        medidor: String? = "M-778899"
    ) = Trabajo(
        id = id,
        cuentaContrato = "90045120",
        aviso = "409182",
        fecha = "2026-11-28",
        hora = "09:30",
        tipo = tipo,
        accion = null,
        cuadrillaId = 5,
        nombreCuadrilla = "Cuadrilla Norte",
        estadoPlataforma = "EN RUTA",
        estadoRespuesta = null,
        resultado = "PENDIENTE",
        direccion = "Av. Los Carrera 450",
        localidad = "Concepción",
        medidor = medidor
    )

    private fun createViewModel(
        trabajo: Trabajo,
        gps: GpsCoordinates? = GpsCoordinates(-36.8201, -73.0444),
        queueStore: CierreQueueStore = InMemoryQueueStore(),
        syncScheduler: SyncScheduler = FakeSyncScheduler(),
        compressedPath: String = "/app/files/compressed.jpg",
        nowIso: String = "2026-11-28T14:30:00Z",
        uuid: String = "evt-uuid-001"
    ): TrabajoDetailViewModel {
        return TrabajoDetailViewModel(
            trabajosRepository = TrabajosRepository(FakeApiService(trabajo)),
            trabajoId = trabajo.id,
            locationProvider = object : LocationProvider {
                override suspend fun capture(): LocationCapture = gps?.let { LocationCapture.Fix(it) }
                    ?: LocationCapture.Unavailable(GpsFailure.NO_RECENT_FIX)
            },
            photoCompressor = object : PhotoCompressor {
                override suspend fun compressToJpeg(sourcePath: String, maxDimensionPx: Int, quality: Int) = compressedPath
            },
            cierreQueueStore = queueStore,
            syncScheduler = syncScheduler,
            nowIsoProvider = { nowIso },
            uuidProvider = { uuid }
        )
    }

    @Test
    fun `ocr prellena indice de consumo y marca correccion cuando el trabajador lo edita`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA"))

        vm.onPhotoCaptured("/tmp/foto_1.jpg", "04521")
        assertEquals("/tmp/foto_1.jpg", vm.formState.value.fotoPath)
        assertEquals("04521", vm.formState.value.ocrSugerido)
        assertEquals("04521", vm.formState.value.indiceConsumo)
        assertFalse(vm.formState.value.corregidoPorTrabajador)

        vm.onIndiceConsumoChanged("04522")
        assertEquals("04522", vm.formState.value.indiceConsumo)
        assertTrue(vm.formState.value.corregidoPorTrabajador)
    }

    @Test
    fun `catalogo de acciones de Lectura incluye LECTURA EFECTIVA y causales de falla canonicas`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA"))
        val labels = vm.accionesDisponibles.value.map { it.label }

        assertEquals(
            listOf(
                "LECTURA EFECTIVA",
                "CASA CERRADA",
                "SIN ACCESO",
                "MEDIDOR ILEGIBLE",
                "SIN MEDIDOR",
                "OBSTACULO / PELIGRO"
            ),
            labels
        )
    }

    @Test
    fun `validacion exige fotografia obligatoria al cerrar trabajo`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA", medidor = "M-778899"))
        vm.onMedidorCoincideChanged(true)
        vm.onIndiceConsumoChanged("04521")

        val ok = vm.confirmarCierre()
        assertFalse(ok)
        assertTrue(vm.formState.value.validationErrors.any { it.contains("fotografía", ignoreCase = true) })
        assertNull(vm.cierreConfirmado.value)
    }

    @Test
    fun `lectura efectiva exige indice de consumo entero mientras causal de falla permite omitirlo`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA", medidor = "M-778899"))
        vm.onPhotoCaptured("/tmp/foto.jpg", null)
        vm.onMedidorCoincideChanged(true)
        vm.onAccionSelected("LECTURA EFECTIVA")

        assertFalse(vm.confirmarCierre())
        assertTrue(vm.formState.value.validationErrors.any { it.contains("índice", ignoreCase = true) })

        vm.onAccionSelected("CASA CERRADA")
        assertTrue(vm.confirmarCierre())
        assertEquals("FALLIDO", vm.cierreConfirmado.value?.resultado)
    }

    @Test
    fun `medidor discrepante o faltante en sistema exige medidor real y marca alerta de discrepancia`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "CORTE", medidor = "M-110022"))
        vm.onPhotoCaptured("/tmp/corte.jpg", "12890")
        vm.onMedidorCoincideChanged(false)

        assertFalse(vm.confirmarCierre())
        assertTrue(vm.formState.value.validationErrors.any { it.contains("medidor", ignoreCase = true) })

        vm.onMedidorRealChanged("M-991122")
        vm.onNumeroSelloChanged("S-88412")
        assertTrue(vm.confirmarCierre())

        val cierre = vm.cierreConfirmado.value
        assertNotNull(cierre)
        assertTrue(cierre!!.hayDiscrepanciaMedidor)
        assertEquals("M-991122", cierre.medidorDetectado)
        assertEquals("S-88412", cierre.numeroSello)
    }

    @Test
    fun `corte permite numero de sello opcional`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "CORTE", medidor = "M-778899"))
        vm.onPhotoCaptured("/tmp/corte.jpg", "04521")
        vm.onMedidorCoincideChanged(true)

        assertTrue(vm.confirmarCierre())
        assertNull(vm.cierreConfirmado.value?.numeroSello)
    }

    @Test
    fun `confirmarCierre captura GPS real, comprime foto, preserva cerrado_en y encola en cola offline`() = runTest {
        val queue = InMemoryQueueStore()
        val scheduler = FakeSyncScheduler()
        val vm = createViewModel(
            trabajo = crearTrabajo(id = 42, tipo = "LECTURA", medidor = "M-778899"),
            gps = GpsCoordinates(-36.8269, -73.0497),
            queueStore = queue,
            syncScheduler = scheduler,
            compressedPath = "/data/user/0/app/files/cierres_pendientes/cierre_42.jpg",
            nowIso = "2026-11-28T15:10:05Z",
            uuid = "11111111-2222-3333-4444-555555555555"
        )

        vm.onPhotoCaptured("/tmp/raw_cam.jpg", "04521")
        vm.onMedidorCoincideChanged(true)
        vm.onAccionSelected("LECTURA EFECTIVA")

        assertTrue(vm.confirmarCierre())

        val queued = queue.getPendingSync()
        assertEquals(1, queued.size)
        val item = queued.first()
        assertEquals("11111111-2222-3333-4444-555555555555", item.clientEventId)
        assertEquals(42, item.trabajoId)
        assertEquals("2026-11-28T15:10:05Z", item.cerradoEn)
        assertEquals(-36.8269, item.gpsLat, 0.0001)
        assertEquals(-73.0497, item.gpsLng, 0.0001)
        assertEquals("/data/user/0/app/files/cierres_pendientes/cierre_42.jpg", item.fotoLocalPath)
        assertFalse(item.synced)
        assertEquals(1, scheduler.scheduledCount)
        assertEquals("COMPLETADO", (vm.cierreConfirmado.value)?.resultado)
    }

    @Test
    fun `confirmarCierre sin GPS disponible no encola cierre y muestra error`() = runTest {
        val queue = InMemoryQueueStore()
        val scheduler = FakeSyncScheduler()
        val vm = createViewModel(
            trabajo = crearTrabajo(id = 42, tipo = "LECTURA", medidor = "M-778899"),
            gps = null,
            queueStore = queue,
            syncScheduler = scheduler
        )

        vm.onPhotoCaptured("/tmp/raw_cam.jpg", "04521")
        vm.onMedidorCoincideChanged(true)
        vm.confirmarCierre()

        assertTrue(queue.getPendingSync().isEmpty())
        assertEquals(0, scheduler.scheduledCount)
        assertNull(vm.cierreConfirmado.value)
        assertTrue(vm.formState.value.validationErrors.any { it.contains("GPS", ignoreCase = true) })
    }
}
