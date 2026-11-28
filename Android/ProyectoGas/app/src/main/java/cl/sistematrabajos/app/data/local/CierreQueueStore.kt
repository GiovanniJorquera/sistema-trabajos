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
    suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity?
}

class RoomCierreQueueStore(private val dao: CierrePendienteDao) : CierreQueueStore {
    override suspend fun enqueue(cierre: CierrePendienteEntity) = dao.insert(cierre)
    override suspend fun getPendingSync(): List<CierrePendienteEntity> = dao.getPendingSync()
    override fun observePendingTrabajoIds(): Flow<List<Int>> = dao.observePendingTrabajoIds()
    override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> = dao.observePendingCierres()
    override suspend fun markAsSynced(clientEventId: String) = dao.markAsSynced(clientEventId)
    override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? =
        dao.getByClientEventId(clientEventId)
}

object EmptyCierreQueueStore : CierreQueueStore {
    override suspend fun enqueue(cierre: CierrePendienteEntity) = Unit
    override suspend fun getPendingSync(): List<CierrePendienteEntity> = emptyList()
    override fun observePendingTrabajoIds(): Flow<List<Int>> = flowOf(emptyList())
    override fun observePendingCierres(): Flow<List<CierrePendienteEntity>> = flowOf(emptyList())
    override suspend fun markAsSynced(clientEventId: String) = Unit
    override suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity? = null
}
