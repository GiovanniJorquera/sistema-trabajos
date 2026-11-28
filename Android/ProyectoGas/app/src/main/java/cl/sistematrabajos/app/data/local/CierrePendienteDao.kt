package cl.sistematrabajos.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface CierrePendienteDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(cierre: CierrePendienteEntity)

    @Query("SELECT * FROM cierres_pendientes WHERE synced = 0 ORDER BY createdAtEpochMs ASC")
    suspend fun getPendingSync(): List<CierrePendienteEntity>

    @Query("SELECT trabajoId FROM cierres_pendientes WHERE synced = 0")
    fun observePendingTrabajoIds(): Flow<List<Int>>

    @Query("SELECT * FROM cierres_pendientes WHERE synced = 0 ORDER BY createdAtEpochMs DESC")
    fun observePendingCierres(): Flow<List<CierrePendienteEntity>>

    @Query("UPDATE cierres_pendientes SET synced = 1 WHERE clientEventId = :clientEventId")
    suspend fun markAsSynced(clientEventId: String)

    @Query("SELECT * FROM cierres_pendientes WHERE clientEventId = :clientEventId LIMIT 1")
    suspend fun getByClientEventId(clientEventId: String): CierrePendienteEntity?
}
