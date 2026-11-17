package cl.sistematrabajos.app.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "motivos_fallo_local")
data class MotivoFalloEntity(
    @PrimaryKey val id: Int,
    val codigo: String,
    val descripcion: String,
    @ColumnInfo(name = "aplica_a") val aplicaA: String,
    @ColumnInfo(name = "requiere_foto") val requiereFoto: Boolean,
    val activo: Boolean
)
