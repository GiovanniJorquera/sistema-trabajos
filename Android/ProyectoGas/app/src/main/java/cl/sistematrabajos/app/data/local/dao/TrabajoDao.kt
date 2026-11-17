package cl.sistematrabajos.app.data.local.dao

import androidx.room.*
import cl.sistematrabajos.app.data.local.entity.TrabajoEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface TrabajoDao {

    @Query("SELECT * FROM trabajos ORDER BY id ASC")
    fun getAllTrabajosFlow(): Flow<List<TrabajoEntity>>

    @Query("SELECT * FROM trabajos WHERE tipo = :tipo ORDER BY id ASC")
    fun getTrabajosByTipoFlow(tipo: String): Flow<List<TrabajoEntity>>

    @Query("SELECT * FROM trabajos WHERE id = :id LIMIT 1")
    suspend fun getTrabajoById(id: Int): TrabajoEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(trabajos: List<TrabajoEntity>)

    @Update
    suspend fun update(trabajo: TrabajoEntity)

    @Query("""
        UPDATE trabajos 
        SET resultado = :resultado,
            accion = :accion,
            lecturaMedidor = :lecturaMedidor,
            numeroSello = :numeroSello,
            motivoFalloCodigo = :motivoFallo,
            observacionFallo = :observacionFallo,
            pendienteSincronizacion = 1
        WHERE id = :trabajoId
    """)
    suspend fun marcarResultadoLocal(
        trabajoId: Int,
        resultado: String,
        accion: String?,
        lecturaMedidor: String?,
        numeroSello: String?,
        motivoFallo: String?,
        observacionFallo: String?
    )

    @Query("UPDATE trabajos SET pendienteSincronizacion = 0 WHERE id = :trabajoId")
    suspend fun marcarSincronizado(trabajoId: Int)

    @Query("DELETE FROM trabajos")
    suspend fun clear()
}
