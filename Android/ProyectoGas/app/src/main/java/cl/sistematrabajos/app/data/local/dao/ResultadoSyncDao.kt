package cl.sistematrabajos.app.data.local.dao

import androidx.room.*
import cl.sistematrabajos.app.data.local.entity.ResultadoSyncEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface ResultadoSyncDao {

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insert(resultado: ResultadoSyncEntity): Long

    @Query("SELECT * FROM cola_resultados_sync WHERE sincronizado = 0 ORDER BY id ASC")
    suspend fun getPendientes(): List<ResultadoSyncEntity>

    @Query("SELECT COUNT(*) FROM cola_resultados_sync WHERE sincronizado = 0")
    fun getPendientesCountFlow(): Flow<Int>

    @Query("UPDATE cola_resultados_sync SET sincronizado = 1 WHERE id IN (:ids)")
    suspend fun marcarSincronizados(ids: List<Long>)

    @Query("UPDATE cola_resultados_sync SET sincronizado = 1 WHERE trabajoId IN (:trabajoIds)")
    suspend fun marcarSincronizadosPorTrabajoIds(trabajoIds: List<Int>)

    @Query("UPDATE cola_resultados_sync SET intentos = intentos + 1, ultimoError = :error WHERE id = :id")
    suspend fun registrarError(id: Long, error: String)

    @Query("DELETE FROM cola_resultados_sync WHERE sincronizado = 1")
    suspend fun limpiarSincronizados()
}
