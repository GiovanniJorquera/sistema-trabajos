package cl.sistematrabajos.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction

@Dao
interface TrabajoDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAll(items: List<TrabajoEntity>)

    @Query("DELETE FROM trabajos_cache")
    suspend fun clearAll()

    @Transaction
    suspend fun replaceAll(items: List<TrabajoEntity>) {
        clearAll()
        upsertAll(items)
    }

    @Query("SELECT * FROM trabajos_cache ORDER BY fecha DESC, hora DESC")
    suspend fun getAll(): List<TrabajoEntity>

    @Query("SELECT * FROM trabajos_cache WHERE id = :id LIMIT 1")
    suspend fun getById(id: Int): TrabajoEntity?

    @Query("UPDATE trabajos_cache SET accion = :accion, resultado = :resultado, updatedAtEpochMs = :updatedAtEpochMs WHERE id = :id")
    suspend fun updateClosureStatus(
        id: Int,
        accion: String,
        resultado: String,
        updatedAtEpochMs: Long = System.currentTimeMillis()
    )

    @Query("SELECT COUNT(*) FROM trabajos_cache")
    suspend fun count(): Int
}
