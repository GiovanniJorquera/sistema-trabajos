package cl.sistematrabajos.app.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey

@Entity(tableName = "cierres_pendientes", indices = [Index(value = ["owner", "synced"])])
data class CierrePendienteEntity(
    @PrimaryKey
    val clientEventId: String,
    val trabajoId: Int,
    val cerradoEn: String,
    val gpsLat: Double,
    val gpsLng: Double,
    val indiceConsumo: String?,
    val indiceOcrSugerido: String?,
    val corregidoPorTrabajador: Boolean,
    val medidorDetectado: String?,
    val hayDiscrepanciaMedidor: Boolean,
    val accion: String,
    val resultado: String,
    val numeroSello: String?,
    val fotoLocalPath: String,
    val synced: Boolean = false,
    val createdAtEpochMs: Long = System.currentTimeMillis(),
    val owner: String? = null,
    val syncIssue: String? = null
)
