package cl.sistematrabajos.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "cola_evidencias_sync")
data class EvidenciaSyncEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val trabajoId: Int,
    val tipoEvidencia: String, // MEDIDOR, SELLO, FACHADA, IMPEDIMENTO, OTRO
    val rutaLocal: String,
    val latitud: Double? = null,
    val longitud: Double? = null,
    val timestamp: String,
    val sincronizado: Boolean = false,
    val intentos: Int = 0,
    val ultimoError: String? = null
)
