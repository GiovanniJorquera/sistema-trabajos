package cl.sistematrabajos.app.sync

import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.network.ApiService
import com.google.gson.JsonObject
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
    private val fileDeleter: (String) -> Boolean = { path -> File(path).delete() }
) {

    suspend fun syncPending(): SyncOutcome {
        val pendientes = queueStore.getPendingSync()
        if (pendientes.isEmpty()) return SyncOutcome.SUCCESS

        for (item in pendientes) {
            val outcome = syncSingle(item)
            if (outcome != SyncOutcome.SUCCESS) {
                return outcome
            }
        }
        return SyncOutcome.SUCCESS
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
            if (response.isSuccessful && response.body()?.success != false) {
                queueStore.markAsSynced(item.clientEventId)
                fileDeleter(item.fotoLocalPath)
                SyncOutcome.SUCCESS
            } else {
                val code = response.code()
                if (code >= 500 || code == 401 || code == 408 || code == 429) {
                    SyncOutcome.RETRY
                } else {
                    SyncOutcome.FAILURE
                }
            }
        } catch (_: Exception) {
            SyncOutcome.RETRY
        }
    }

    companion object {
        fun buildPayloadJson(item: CierrePendienteEntity): String {
            val json = JsonObject().apply {
                addProperty("client_event_id", item.clientEventId)
                addProperty("cerrado_en", item.cerradoEn)
                addProperty("gps_lat", item.gpsLat)
                addProperty("gps_lng", item.gpsLng)
                addProperty("accion", item.accion)
                addProperty("resultado", item.resultado)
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
