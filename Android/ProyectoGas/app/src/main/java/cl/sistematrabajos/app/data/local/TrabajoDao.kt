package cl.sistematrabajos.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
abstract class TrabajoDao {
    @Query("SELECT * FROM trabajos_local WHERE usuario_id = :usuarioId ORDER BY fecha, hora, id")
    abstract fun observarTodos(usuarioId: Int): Flow<List<TrabajoEntity>>

    @Query("SELECT * FROM trabajos_local WHERE id = :id AND usuario_id = :usuarioId LIMIT 1")
    abstract fun observarPorId(id: Int, usuarioId: Int): Flow<TrabajoEntity?>

    @Query("SELECT id FROM trabajos_local WHERE usuario_id = :usuarioId AND estado_sync = 'PENDIENTE_SYNC'")
    abstract suspend fun obtenerIdsPendientesSync(usuarioId: Int): List<Int>

    @Query("SELECT * FROM trabajos_local WHERE usuario_id = :usuarioId AND estado_sync = 'PENDIENTE_SYNC' ORDER BY id")
    abstract suspend fun obtenerPendientesSync(usuarioId: Int): List<TrabajoEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun guardarAsignaciones(asignaciones: List<TrabajoEntity>)

    @Query(
        """
        DELETE FROM trabajos_local
        WHERE usuario_id = :usuarioId
          AND estado_sync = 'SINCRONIZADO'
          AND id NOT IN (:idsActuales)
        """
    )
    abstract suspend fun borrarAsignacionesObsoletas(usuarioId: Int, idsActuales: List<Int>)

    @Query(
        "DELETE FROM trabajos_local WHERE usuario_id = :usuarioId AND estado_sync = 'SINCRONIZADO'"
    )
    abstract suspend fun borrarTodasLasAsignacionesSincronizadas(usuarioId: Int)

    @Query(
        """
        UPDATE trabajos_local
        SET resultado = :resultado,
            motivo_fallo_id = :motivoFalloId,
            observacion_fallo = :observacionFallo,
            lectura_medidor = :lecturaMedidor,
            numero_sello = :numeroSello,
            coordenada_x = :coordenadaX,
            coordenada_y = :coordenadaY,
            fecha_ejecucion = :fechaEjecucion,
            hora_ejecucion = :horaEjecucion,
            estado_sync = 'PENDIENTE_SYNC'
        WHERE id = :trabajoId AND usuario_id = :usuarioId
        """
    )
    abstract suspend fun guardarResultadoLocal(
        trabajoId: Int,
        resultado: String,
        motivoFalloId: Int?,
        observacionFallo: String?,
        lecturaMedidor: String?,
        numeroSello: String?,
        coordenadaX: String,
        coordenadaY: String,
        fechaEjecucion: String,
        horaEjecucion: String,
        usuarioId: Int
    ): Int

    @Query("UPDATE trabajos_local SET estado_sync = 'SINCRONIZADO' WHERE usuario_id = :usuarioId AND id IN (:ids)")
    abstract suspend fun marcarSincronizados(ids: List<Int>, usuarioId: Int)

    @Transaction
    open suspend fun guardarAsignacionesSinReemplazarPendientes(
        asignaciones: List<TrabajoEntity>,
        usuarioId: Int
    ) {
        val pendientes = obtenerIdsPendientesSync(usuarioId).toSet()
        val asignacionesActuales = asignaciones.filterNot { it.id in pendientes }
        if (asignacionesActuales.isNotEmpty()) {
            guardarAsignaciones(asignacionesActuales)
        }

        val idsActuales = asignaciones.map { it.id }.distinct()
        if (idsActuales.isEmpty()) {
            borrarTodasLasAsignacionesSincronizadas(usuarioId)
        } else {
            borrarAsignacionesObsoletas(usuarioId, idsActuales)
        }
    }
}
