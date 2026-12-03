package cl.sistematrabajos.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface CierrePendienteDao {

    @Insert(onConflict = OnConflictStrategy.ABORT)
    suspend fun insert(cierre: CierrePendienteEntity)

    @Query("SELECT * FROM cierres_pendientes WHERE owner = :owner AND synced = 0 AND (syncIssue IS NULL OR syncIssue = 'RETRY') ORDER BY createdAtEpochMs ASC")
    suspend fun getPendingSync(owner: String): List<CierrePendienteEntity>

    @Query("SELECT trabajoId FROM cierres_pendientes WHERE owner = :owner AND synced = 0")
    fun observePendingTrabajoIds(owner: String): Flow<List<Int>>

    @Query("SELECT * FROM cierres_pendientes WHERE owner = :owner AND synced = 0 ORDER BY createdAtEpochMs DESC")
    fun observePendingCierres(owner: String): Flow<List<CierrePendienteEntity>>

    @Query("UPDATE cierres_pendientes SET synced = 1, syncIssue = NULL WHERE owner = :owner AND clientEventId = :clientEventId")
    suspend fun markAsSynced(owner: String, clientEventId: String)

    @Query("SELECT * FROM cierres_pendientes WHERE owner = :owner AND clientEventId = :clientEventId LIMIT 1")
    suspend fun getByClientEventId(owner: String, clientEventId: String): CierrePendienteEntity?
    @Query("UPDATE cierres_pendientes SET syncIssue = :issue WHERE owner = :owner AND clientEventId = :eventId AND synced = 0")
    suspend fun setSyncIssue(owner: String, eventId: String, issue: String)

    @Query("SELECT COUNT(*) FROM cierres_pendientes WHERE owner = :owner AND synced = 1")
    fun observeSyncedCount(owner: String): Flow<Int>
}
