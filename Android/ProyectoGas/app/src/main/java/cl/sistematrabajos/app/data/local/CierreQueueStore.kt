package cl.sistematrabajos.app.data.local

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf

/**
 * Abstracción de la cola local de cierres pendientes para desacoplar ViewModels y Workers de Room en tests JVM.
 */
interface CierreQueueStore {
    suspend fun enqueue(cierre: CierrePendienteEntity)
    suspend fun getPendingSync(): List<CierrePendienteEntity>
    fun observePendingTrabajoIds(): Flow<List<Int>>
    fun observePendingCierres(): Flow<List<CierrePendienteEntity>> = flowOf(emptyList())
    suspend fun markAsSynced(clientEventId: String)
    suspend fun setSyncIssue(clientEventId: String, issue: String) = Unit
    fun observeSyncedCount(): Flow<Int> = flowOf(0)
    suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity?
}

class RoomCierreQueueStore(private val dao: CierrePendienteDao, private val owner: String) : CierreQueueStore {
    override suspend fun enqueue(cierre: CierrePendienteEntity) = dao.insert(cierre.copy(owner = owner))
    override suspend fun getPendingSync(): List<CierrePendienteEntity> = dao.getPendingSync(owner)
    override fun observePendingTrabajoIds(): Flow<List<Int>> = dao.observePendingTrabajoIds(owner)
    override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> = dao.observePendingCierres(owner)
    override suspend fun markAsSynced(clientEventId: String) = dao.markAsSynced(owner, clientEventId)
    override fun observeSyncedCount() = dao.observeSyncedCount(owner)
    override suspend fun setSyncIssue(clientEventId: String, issue: String) = dao.setSyncIssue(owner, clientEventId, issue)
    override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? =
        dao.getByClientEventId(owner, clientEventId)
}

object EmptyCierreQueueStore : CierreQueueStore {
    override suspend fun enqueue(cierre: CierrePendienteEntity) = Unit
    override suspend fun getPendingSync(): List<CierrePendienteEntity> = emptyList()
    override fun observePendingTrabajoIds(): Flow<List<Int>> = flowOf(emptyList())
    override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> = flowOf(emptyList())
    override suspend fun markAsSynced(clientEventId: String) = Unit
    override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? = null
}
