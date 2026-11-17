package cl.sistematrabajos.app.data.sync

import android.content.Context
import androidx.work.*
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.model.BatchSyncRequest
import cl.sistematrabajos.app.network.RetrofitClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.util.concurrent.TimeUnit

class SyncTrabajosWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val database = AppDatabase.getInstance(applicationContext)
        val tokenManager = TokenManager(applicationContext)
        val apiService = RetrofitClient.create(tokenManager) { /* no-op en worker */ }

        try {
            // 1. Sincronizar resoluciones de trabajo pendientes (lote JSON ligero)
            val resultadosPendientes = database.resultadoSyncDao().getPendientes()
            if (resultadosPendientes.isNotEmpty()) {
                val syncItems = resultadosPendientes.map { it.toSyncItem() }
                val response = apiService.sincronizarBatch(BatchSyncRequest(syncItems))

                if (response.isSuccessful && response.body()?.success == true) {
                    val body = response.body()!!
                    if (body.procesados.isNotEmpty()) {
                        database.resultadoSyncDao().marcarSincronizadosPorTrabajoIds(body.procesados)
                        for (trabajoId in body.procesados) {
                            database.trabajoDao().marcarSincronizado(trabajoId)
                        }
                    }
                } else {
                    for (item in resultadosPendientes) {
                        database.resultadoSyncDao().registrarError(
                            item.id,
                            "Error HTTP ${response.code()}: ${response.message()}"
                        )
                    }
                }
            }

            // 2. Sincronizar evidencias fotográficas pendientes (segundo plano desacoplado)
            val evidenciasPendientes = database.evidenciaSyncDao().getPendientes()
            for (ev in evidenciasPendientes) {
                val file = File(ev.rutaLocal)
                if (!file.exists()) {
                    database.evidenciaSyncDao().registrarError(ev.id, "Archivo no encontrado en dispositivo")
                    continue
                }

                val requestFile = file.asRequestBody("image/jpeg".toMediaTypeOrNull())
                val bodyFoto = MultipartBody.Part.createFormData("foto", file.name, requestFile)
                val bodyTipo = ev.tipoEvidencia.toRequestBody("text/plain".toMediaTypeOrNull())
                val bodyLat = ev.latitud?.toString()?.toRequestBody("text/plain".toMediaTypeOrNull())
                val bodyLng = ev.longitud?.toString()?.toRequestBody("text/plain".toMediaTypeOrNull())
                val bodyTs = ev.timestamp.toRequestBody("text/plain".toMediaTypeOrNull())

                val evResponse = apiService.subirEvidencia(
                    trabajoId = ev.trabajoId,
                    foto = bodyFoto,
                    tipoEvidencia = bodyTipo,
                    latitud = bodyLat,
                    longitud = bodyLng,
                    timestamp = bodyTs
                )

                if (evResponse.isSuccessful && evResponse.body()?.success == true) {
                    database.evidenciaSyncDao().marcarSincronizado(ev.id)
                } else {
                    database.evidenciaSyncDao().registrarError(
                        ev.id,
                        "Error subida ${evResponse.code()}: ${evResponse.message()}"
                    )
                }
            }

            // 3. Limpiar registros ya confirmados
            database.resultadoSyncDao().limpiarSincronizados()
            database.evidenciaSyncDao().limpiarSincronizados()

            Result.success()
        } catch (e: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val SYNC_PERIODIC_WORK_NAME = "sync_trabajos_periodic"
        private const val SYNC_IMMEDIATE_WORK_NAME = "sync_trabajos_immediate"

        /**
         * Encola sincronización periódica cada 15 minutos sujeta a conectividad de red (ADR 0002).
         */
        fun programarSincronizacionPeriodica(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val periodicRequest = PeriodicWorkRequestBuilder<SyncTrabajosWorker>(
                15, TimeUnit.MINUTES
            )
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                SYNC_PERIODIC_WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                periodicRequest
            )
        }

        /**
         * Dispara una sincronización inmediata al guardar resultados o detectar reconexión.
         */
        fun ejecutarSincronizacionInmediata(context: Context) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val oneTimeRequest = OneTimeWorkRequestBuilder<SyncTrabajosWorker>()
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniqueWork(
                SYNC_IMMEDIATE_WORK_NAME,
                ExistingWorkPolicy.REPLACE,
                oneTimeRequest
            )
        }
    }
}
