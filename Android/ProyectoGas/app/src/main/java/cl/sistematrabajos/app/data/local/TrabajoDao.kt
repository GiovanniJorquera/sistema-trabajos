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

    @Query("DELETE FROM trabajos_por_usuario WHERE owner = :owner")
    suspend fun clearAll(owner: String)

    @Transaction
    suspend fun replaceAll(owner: String, items: List<TrabajoEntity>) {
        clearAll(owner)
        upsertAll(items)
    }

    @Query("SELECT * FROM trabajos_por_usuario WHERE owner = :owner ORDER BY fecha DESC, hora DESC")
    suspend fun getAll(owner: String): List<TrabajoEntity>

    @Query("SELECT * FROM trabajos_por_usuario WHERE owner = :owner AND id = :id LIMIT 1")
    suspend fun getById(owner: String, id: Int): TrabajoEntity?

    @Query("UPDATE trabajos_por_usuario SET accion = :accion, resultado = :resultado, updatedAtEpochMs = :updatedAtEpochMs WHERE owner = :owner AND id = :id")
    suspend fun updateClosureStatus(
        owner: String,
        id: Int,
        accion: String,
        resultado: String,
        updatedAtEpochMs: Long = System.currentTimeMillis()
    )

    @Query("SELECT COUNT(*) FROM trabajos_por_usuario WHERE owner = :owner")
    suspend fun count(owner: String): Int
}
