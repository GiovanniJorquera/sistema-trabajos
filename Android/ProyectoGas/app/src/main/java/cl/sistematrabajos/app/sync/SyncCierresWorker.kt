package cl.sistematrabajos.app.sync

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.RoomCierreQueueStore
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.network.RetrofitClient

class SyncCierresWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val db = AppDatabase.getInstance(applicationContext)
        val queueStore = RoomCierreQueueStore(db.cierrePendienteDao())
        val tokenManager = TokenManager(applicationContext)
        val apiService = RetrofitClient.create(tokenManager) {}
        val processor = CierreSyncProcessor(queueStore, apiService)

        return when (processor.syncPending()) {
            SyncOutcome.SUCCESS -> Result.success()
            SyncOutcome.RETRY -> Result.retry()
            SyncOutcome.FAILURE -> Result.failure()
        }
    }
}
