package cl.sistematrabajos.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import cl.sistematrabajos.app.model.ResultadoSyncItem

@Entity(tableName = "cola_resultados_sync")
data class ResultadoSyncEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val trabajoId: Int,
    val resultado: String, // COMPLETADO o FALLIDO
    val lecturaMedidor: String? = null,
    val numeroSello: String? = null,
    val motivoFallo: String? = null,
    val observacionFallo: String? = null,
    val latitud: Double? = null,
    val longitud: Double? = null,
    val timestampTerreno: String,
    val sincronizado: Boolean = false,
    val intentos: Int = 0,
    val ultimoError: String? = null
) {
    fun toSyncItem(): ResultadoSyncItem = ResultadoSyncItem(
        trabajoId = trabajoId,
        resultado = resultado,
        lecturaMedidor = lecturaMedidor,
        numeroSello = numeroSello,
        motivoFallo = motivoFallo,
        observacionFallo = observacionFallo,
        latitud = latitud,
        longitud = longitud,
        timestampTerreno = timestampTerreno
    )
}
