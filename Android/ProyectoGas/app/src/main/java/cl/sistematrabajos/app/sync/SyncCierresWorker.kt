package cl.sistematrabajos.app.sync

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import cl.sistematrabajos.app.SistemaTrabajosApp

class SyncCierresWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val generation = inputData.getString(WorkManagerSyncScheduler.SESSION_GENERATION)
            ?: return Result.success()
        val container = (applicationContext as SistemaTrabajosApp).container
        val session = container.tokenManager.currentSession() ?: return Result.success()
        if (generation != session.generation) return Result.success()

        val processor = CierreSyncProcessor(
            queueStore = container.queueFor(session),
            apiService = container.apiFor(session),
            owner = session.owner,
            isCurrentSession = { container.tokenManager.isCurrent(session) }
        )

        return when (processor.syncPending()) {
            SyncOutcome.SUCCESS -> Result.success()
            SyncOutcome.RETRY -> Result.retry()
            SyncOutcome.FAILURE -> Result.success() // La intervención queda registrada en Room.
        }
    }
}
