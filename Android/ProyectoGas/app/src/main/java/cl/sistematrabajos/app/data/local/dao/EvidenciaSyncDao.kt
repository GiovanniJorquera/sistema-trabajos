package cl.sistematrabajos.app.data.local.dao

import androidx.room.*
import cl.sistematrabajos.app.data.local.entity.EvidenciaSyncEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface EvidenciaSyncDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(evidencia: EvidenciaSyncEntity): Long

    @Query("SELECT * FROM cola_evidencias_sync WHERE sincronizado = 0 ORDER BY id ASC")
    suspend fun getPendientes(): List<EvidenciaSyncEntity>

    @Query("SELECT COUNT(*) FROM cola_evidencias_sync WHERE sincronizado = 0")
    fun getPendientesCountFlow(): Flow<Int>

    @Query("UPDATE cola_evidencias_sync SET sincronizado = 1 WHERE id = :id")
    suspend fun marcarSincronizado(id: Long)

    @Query("UPDATE cola_evidencias_sync SET intentos = intentos + 1, ultimoError = :error WHERE id = :id")
    suspend fun registrarError(id: Long, error: String)

    @Query("DELETE FROM cola_evidencias_sync WHERE sincronizado = 1")
    suspend fun limpiarSincronizados()
}
