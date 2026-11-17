package cl.sistematrabajos.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import cl.sistematrabajos.app.model.MotivoFalloDto

@Entity(tableName = "catalogo_motivos_fallo")
data class MotivoFalloEntity(
    @PrimaryKey val id: Int,
    val codigo: String,
    val descripcion: String,
    val aplicaA: String, // CORTE, REPOSICION, AMBOS
    val requiereFoto: Boolean,
    val activo: Boolean
) {
    companion object {
        fun fromDto(dto: MotivoFalloDto): MotivoFalloEntity = MotivoFalloEntity(
            id = dto.id,
            codigo = dto.codigo,
            descripcion = dto.descripcion,
            aplicaA = dto.aplicaA,
            requiereFoto = dto.requiereFoto,
            activo = dto.activo
        )
    }
}
