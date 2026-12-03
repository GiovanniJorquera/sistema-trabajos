package cl.sistematrabajos.app.sync

import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.network.ApiService
import com.google.gson.JsonObject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File

enum class SyncOutcome {
    SUCCESS,
    RETRY,
    FAILURE
}

class CierreSyncProcessor(
    private val queueStore: CierreQueueStore,
    private val apiService: ApiService,
    private val owner: String,
    private val isCurrentSession: suspend () -> Boolean,
    private val fileDeleter: (String) -> Boolean = { path -> File(path).delete() }
) {

    suspend fun syncPending(): SyncOutcome = syncLock.withLock {
        val pendientes = queueStore.getPendingSync()
        if (!isCurrentSession()) return@withLock SyncOutcome.SUCCESS

        var hasRetry = false
        var hasFailure = false

        for (item in pendientes) {
            if (!isCurrentSession()) return@withLock SyncOutcome.SUCCESS
            if (item.owner != owner) continue
            val outcome = syncSingle(item)
            if (!isCurrentSession()) return@withLock SyncOutcome.SUCCESS
            when (outcome) {
                SyncOutcome.SUCCESS -> Unit
                SyncOutcome.RETRY -> {
                    queueStore.setSyncIssue(item.clientEventId, "RETRY")
                    hasRetry = true
                }
                SyncOutcome.FAILURE -> {
                    queueStore.setSyncIssue(item.clientEventId, "INTERVENTION")
                    hasFailure = true
                }
            }
        }

        when {
            hasRetry -> SyncOutcome.RETRY
            hasFailure -> SyncOutcome.FAILURE
            else -> SyncOutcome.SUCCESS
        }
    }

    private suspend fun syncSingle(item: CierrePendienteEntity): SyncOutcome {
        val fotoFile = File(item.fotoLocalPath)
        if (!fotoFile.exists()) {
            return SyncOutcome.FAILURE
        }

        val fotoPart = MultipartBody.Part.createFormData(
            name = "foto",
            filename = fotoFile.name,
            body = fotoFile.asRequestBody("image/jpeg".toMediaType())
        )

        val payloadJson = buildPayloadJson(item)
        val payloadBody = payloadJson.toRequestBody("text/plain".toMediaType())

        return try {
            val response = apiService.enviarCierre(item.trabajoId, fotoPart, payloadBody)
            val confirmacion = response.body()
            if (!isCurrentSession()) return SyncOutcome.RETRY
            if (response.isSuccessful && confirmacion?.success == true &&
                confirmacion.trabajoId == item.trabajoId && confirmacion.clientEventId == item.clientEventId &&
                (confirmacion.lecturaOcrId ?: 0) > 0 && !confirmacion.fotoUrl.isNullOrBlank()
            ) {
                queueStore.markAsSynced(item.clientEventId)
                fileDeleter(item.fotoLocalPath)
                SyncOutcome.SUCCESS
            } else {
                val code = response.code()
                if (response.isSuccessful || code >= 500 || code == 401 || code == 408 || code == 429) {
                    SyncOutcome.RETRY
                } else {
                    SyncOutcome.FAILURE
                }
            }
        } catch (cancellation: CancellationException) {
            throw cancellation
        } catch (_: Exception) {
            SyncOutcome.RETRY
        }
    }

    companion object {
        private val syncLock = Mutex()

        fun buildPayloadJson(item: CierrePendienteEntity): String {
            val json = JsonObject().apply {
                addProperty("client_event_id", item.clientEventId)
                addProperty("cerrado_en", item.cerradoEn)
                addProperty("gps_lat", item.gpsLat)
                addProperty("gps_lng", item.gpsLng)
                addProperty("accion", item.accion)
                addProperty("resultado", item.resultado)
                addProperty("corregido_por_trabajador", item.corregidoPorTrabajador)
                if (!item.indiceConsumo.isNullOrBlank()) {
                    addProperty("indice_consumo", item.indiceConsumo)
                }
                if (!item.indiceOcrSugerido.isNullOrBlank()) {
                    addProperty("indice_ocr_sugerido", item.indiceOcrSugerido)
                }
                if (!item.medidorDetectado.isNullOrBlank()) {
                    addProperty("medidor_detectado", item.medidorDetectado)
                }
                if (!item.numeroSello.isNullOrBlank()) {
                    addProperty("numero_sello", item.numeroSello)
                }
            }
            return json.toString()
        }
    }
}
