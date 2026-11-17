package cl.sistematrabajos.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Transaction
import kotlinx.coroutines.flow.Flow

@Dao
abstract class MotivoFalloDao {
    @Query(
        """
        SELECT * FROM motivos_fallo_local
        WHERE activo = 1 AND (aplica_a = :ambito OR aplica_a = 'AMBOS')
        ORDER BY descripcion
        """
    )
    abstract fun observarPorAmbito(ambito: String): Flow<List<MotivoFalloEntity>>

    @Query("DELETE FROM motivos_fallo_local")
    abstract suspend fun borrarTodos()

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    abstract suspend fun insertarTodos(motivos: List<MotivoFalloEntity>)

    @Transaction
    open suspend fun reemplazarCatalogo(motivos: List<MotivoFalloEntity>) {
        borrarTodos()
        insertarTodos(motivos)
    }
}
