package cl.sistematrabajos.app.data.sync

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.model.ResultadoSyncRequest
import cl.sistematrabajos.app.model.SyncBatchRequest
import cl.sistematrabajos.app.network.RetrofitClient
import kotlinx.coroutines.flow.firstOrNull
import retrofit2.Response
import java.io.IOException

class SincronizarTrabajosWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val trabajoDao = AppDatabase.getInstance(applicationContext).trabajoDao()
        val tokenManager = TokenManager(applicationContext)
        if (tokenManager.tokenFlow.firstOrNull().isNullOrBlank()) {
            return Result.failure()
        }
        val usuarioId = tokenManager.usuarioIdFlow.firstOrNull() ?: return Result.failure()
        val pendientes = trabajoDao.obtenerPendientesSync(usuarioId)
        if (pendientes.isEmpty()) return Result.success()

        val apiService = RetrofitClient.create(tokenManager) {}
        val resultados = pendientes.map { trabajo ->
            ResultadoSyncRequest(
                trabajoId = trabajo.id,
                resultado = requireNotNull(trabajo.resultado),
                lecturaMedidor = trabajo.lecturaMedidor,
                numeroSello = trabajo.numeroSello,
                motivoFalloId = trabajo.motivoFalloId,
                observacionFallo = trabajo.observacionFallo,
                coordenadaX = trabajo.coordenadaX?.toDoubleOrNull(),
                coordenadaY = trabajo.coordenadaY?.toDoubleOrNull(),
                fechaEjecucion = trabajo.fechaEjecucion,
                horaEjecucion = trabajo.horaEjecucion,
                evidenciaFotografica = null
            )
        }

        val response: Response<cl.sistematrabajos.app.model.SyncBatchResponse>
        try {
            response = apiService.sincronizarBatch(SyncBatchRequest(resultados))
        } catch (_: IOException) {
            return Result.retry()
        }

        if (response.code() >= 500 || response.code() == 408 || response.code() == 429) {
            return Result.retry()
        }
        if (!response.isSuccessful) {
            Log.e(TAG, "Batch synchronization rejected with HTTP ${response.code()}")
            return Result.failure(workDataOf("http_code" to response.code()))
        }

        val body = response.body() ?: return Result.retry()
        if (!body.success) {
            Log.e(TAG, "Batch synchronization returned success=false")
            return Result.failure(workDataOf("error" to body.errores.joinToString()))
        }

        val procesados = body.procesados.distinct()
        if (procesados.isNotEmpty()) {
            trabajoDao.marcarSincronizados(procesados, usuarioId)
        }

        return if (procesados.toSet().containsAll(pendientes.map { it.id }) &&
            trabajoDao.obtenerPendientesSync(usuarioId).isEmpty()
        ) {
            Result.success()
        } else {
            Result.retry()
        }
    }

    private companion object {
        const val TAG = "SincronizarTrabajos"
    }
}
