package cl.sistematrabajos.app.sync

import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody.Companion.toResponseBody
import okio.Buffer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.Response
import java.io.File
import java.io.IOException

class CierreSyncProcessorTest {

    private class FakeQueueStore(initial: List<CierrePendienteEntity>) : CierreQueueStore {
        private val items = MutableStateFlow(initial)

        override suspend fun enqueue(cierre: CierrePendienteEntity) {
            items.value = items.value + cierre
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

    private class FakeSyncApiService(
        private val onEnviar: suspend (Int, MultipartBody.Part, RequestBody) -> Response<CierreResponse>
    ) : ApiService {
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
            Response.success(TrabajosResponse(true, emptyList(), 0))

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = onEnviar(trabajoId, foto, payload)
    }

    private fun createTempPhoto(): File {
        val file = File.createTempFile("test_evidencia_", ".jpg")
        file.writeBytes(byteArrayOf(0xFF.toByte(), 0xD8.toByte(), 0xFF.toByte(), 0xD9.toByte()))
        return file
    }

    private fun crearCierrePendiente(
        clientEventId: String = "evt-uuid-123",
        trabajoId: Int = 77,
        cerradoEn: String = "2026-11-28T13:45:12Z",
        fotoPath: String
    ) = CierrePendienteEntity(
        clientEventId = clientEventId,
        trabajoId = trabajoId,
        cerradoEn = cerradoEn,
        gpsLat = -36.8269,
        gpsLng = -73.0497,
        indiceConsumo = "04521",
        indiceOcrSugerido = "04520",
        corregidoPorTrabajador = true,
        medidorDetectado = "M-9911",
        hayDiscrepanciaMedidor = false,
        accion = "LECTURA EFECTIVA",
        resultado = "COMPLETADO",
        numeroSello = null,
        fotoLocalPath = fotoPath,
        synced = false
    )

    @Test
    fun `sync exitoso con 200 OK preserva cerrado_en, marca sincronizado y elimina foto local`() = runTest {
        val tempPhoto = createTempPhoto()
        val entidad = crearCierrePendiente(
            clientEventId = "evt-ok-1",
            trabajoId = 77,
            cerradoEn = "2026-11-28T13:45:12Z",
            fotoPath = tempPhoto.absolutePath
        )
        val queue = FakeQueueStore(listOf(entidad))
        var capturedPayload = ""
        var capturedTrabajoId = -1

        val api = FakeSyncApiService { trabajoId, _, payload ->
            capturedTrabajoId = trabajoId
            val buffer = Buffer()
            payload.writeTo(buffer)
            capturedPayload = buffer.readUtf8()
            Response.success(
                CierreResponse(
                    success = true,
                    idempotente = false,
                    trabajoId = trabajoId,
                    lecturaOcrId = 501,
                    fotoUrl = "/api/evidencias/202611/cierre_77.jpg"
                )
            )
        }

        val processor = CierreSyncProcessor(queue, api)
        val outcome = processor.syncPending()

        assertEquals(SyncOutcome.SUCCESS, outcome)
        assertEquals(77, capturedTrabajoId)
        assertTrue(capturedPayload.contains("\"client_event_id\":\"evt-ok-1\""))
        assertTrue(capturedPayload.contains("\"cerrado_en\":\"2026-11-28T13:45:12Z\""))
        assertTrue(capturedPayload.contains("\"corregido_por_trabajador\":true"))
        assertTrue(queue.getByClientEventId("evt-ok-1")?.synced == true)
        assertTrue(queue.getPendingSync().isEmpty())
        assertFalse(tempPhoto.exists())
    }

    @Test
    fun `error de red o 500 retorna RETRY y NO marca sincronizado ni elimina foto local`() = runTest {
        val tempPhoto = createTempPhoto()
        try {
            val entidad = crearCierrePendiente(
                clientEventId = "evt-retry-1",
                fotoPath = tempPhoto.absolutePath
            )
            val queue = FakeQueueStore(listOf(entidad))
            val api = FakeSyncApiService { _, _, _ ->
                throw IOException("Sin conexión a internet")
            }

            val processor = CierreSyncProcessor(queue, api)
            val outcome = processor.syncPending()

            assertEquals(SyncOutcome.RETRY, outcome)
            assertFalse(queue.getByClientEventId("evt-retry-1")?.synced ?: true)
            assertEquals(1, queue.getPendingSync().size)
            assertTrue(tempPhoto.exists())
        } finally {
            tempPhoto.delete()
        }
    }

    @Test
    fun `respuesta no exitosa 400 preserva foto local y no marca sincronizado`() = runTest {
        val tempPhoto = createTempPhoto()
        try {
            val entidad = crearCierrePendiente(
                clientEventId = "evt-400-1",
                fotoPath = tempPhoto.absolutePath
            )
            val queue = FakeQueueStore(listOf(entidad))
            val api = FakeSyncApiService { _, _, _ ->
                Response.error(400, "{\"success\":false}".toResponseBody("application/json".toMediaType()))
            }

            val processor = CierreSyncProcessor(queue, api)
            val outcome = processor.syncPending()

            assertEquals(SyncOutcome.FAILURE, outcome)
            assertFalse(queue.getByClientEventId("evt-400-1")?.synced ?: true)
            assertTrue(tempPhoto.exists())
        } finally {
            tempPhoto.delete()
        }
    }

    @Test
    fun `si un cierre falla con 400 no bloquea el envio de los cierres posteriores en cola`() = runTest {
        val fotoBad = createTempPhoto()
        val fotoGood = createTempPhoto()
        try {
            val cierreBad = crearCierrePendiente(
                clientEventId = "evt-bad-1",
                trabajoId = 10,
                fotoPath = fotoBad.absolutePath
            )
            val cierreGood = crearCierrePendiente(
                clientEventId = "evt-good-2",
                trabajoId = 20,
                fotoPath = fotoGood.absolutePath
            )
            val queue = FakeQueueStore(listOf(cierreBad, cierreGood))
            val api = FakeSyncApiService { trabajoId, _, _ ->
                if (trabajoId == 10) {
                    Response.error(400, "{\"success\":false}".toResponseBody("application/json".toMediaType()))
                } else {
                    Response.success(CierreResponse(success = true, trabajoId = trabajoId))
                }
            }

            val processor = CierreSyncProcessor(queue, api)
            val outcome = processor.syncPending()

            assertEquals(SyncOutcome.FAILURE, outcome)
            assertFalse(queue.getByClientEventId("evt-bad-1")?.synced ?: true)
            assertTrue(queue.getByClientEventId("evt-good-2")?.synced == true)
            assertTrue(fotoBad.exists())
            assertFalse(fotoGood.exists())
            assertEquals(listOf("evt-bad-1"), queue.getPendingSync().map { it.clientEventId })
        } finally {
            fotoBad.delete()
            fotoGood.delete()
        }
    }
    @Test
    fun `el servidor debe confirmar el mismo trabajo antes de retirar la evidencia`() = runTest {
        val foto = createTempPhoto()
        try {
            val item = crearCierrePendiente(fotoPath = foto.absolutePath)
            for (respuesta in listOf(null, CierreResponse(success = true, trabajoId = item.trabajoId + 1))) {
                val cola = FakeQueueStore(listOf(item))
                val api = FakeSyncApiService { _, _, _ -> Response.success(respuesta) }
                assertEquals(SyncOutcome.RETRY, CierreSyncProcessor(cola, api).syncPending())
                assertEquals(listOf(item), cola.getPendingSync())
                assertTrue(foto.exists())
            }
        } finally {
            foto.delete()
        }
    }
}
