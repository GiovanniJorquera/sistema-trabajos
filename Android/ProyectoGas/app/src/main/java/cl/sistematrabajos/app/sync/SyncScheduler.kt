package cl.sistematrabajos.app.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkInfo
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import androidx.work.workDataOf
import java.util.concurrent.TimeUnit

interface SyncScheduler {
    fun scheduleSync()
    fun observeActive(): Flow<Boolean> = flowOf(false)
}

class WorkManagerSyncScheduler(private val context: Context, private val generation: String) : SyncScheduler {

    private val workManager = WorkManager.getInstance(context)
    private val workName = "$UNIQUE_WORK_NAME:$generation"

    override fun observeActive(): Flow<Boolean> = workManager.getWorkInfosForUniqueWorkFlow(workName)
        .map { jobs -> jobs.any { it.state == WorkInfo.State.RUNNING } }

    override fun scheduleSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val request = OneTimeWorkRequestBuilder<SyncCierresWorker>()
            .setConstraints(constraints)
            .setInputData(workDataOf(SESSION_GENERATION to generation))
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()

        workManager.enqueueUniqueWork(
            workName,
            ExistingWorkPolicy.APPEND_OR_REPLACE,
            request
        )
    }

    companion object {
        const val SESSION_GENERATION = "session_generation"
        private const val UNIQUE_WORK_NAME = "sync_cierres_pendientes"
    }
}

object NoOpSyncScheduler : SyncScheduler {
    override fun scheduleSync() = Unit
}
