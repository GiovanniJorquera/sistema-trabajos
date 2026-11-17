package cl.sistematrabajos.app.data.local.dao

import androidx.room.*
import cl.sistematrabajos.app.data.local.entity.MotivoFalloEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface MotivoFalloDao {

    @Query("SELECT * FROM catalogo_motivos_fallo WHERE activo = 1 ORDER BY id ASC")
    fun getAllActivosFlow(): Flow<List<MotivoFalloEntity>>

    @Query("""
        SELECT * FROM catalogo_motivos_fallo 
        WHERE activo = 1 AND (aplicaA = :tipo OR aplicaA = 'AMBOS') 
        ORDER BY id ASC
    """)
    fun getByTipoFlow(tipo: String): Flow<List<MotivoFalloEntity>>

    @Query("SELECT * FROM catalogo_motivos_fallo WHERE codigo = :codigo LIMIT 1")
    suspend fun getByCodigo(codigo: String): MotivoFalloEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(motivos: List<MotivoFalloEntity>)

    @Query("DELETE FROM catalogo_motivos_fallo")
    suspend fun clear()
}
