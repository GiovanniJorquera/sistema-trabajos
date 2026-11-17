package cl.sistematrabajos.app.data.local

import androidx.room.ColumnInfo
import androidx.room.Entity
import androidx.room.Index

object EstadoSync {
    const val SINCRONIZADO = "SINCRONIZADO"
    const val PENDIENTE_SYNC = "PENDIENTE_SYNC"
}

@Entity(
    tableName = "trabajos_local",
    primaryKeys = ["id", "usuario_id"],
    indices = [Index(value = ["usuario_id", "tipo", "aviso"], unique = true)]
)
data class TrabajoEntity(
    val id: Int,
    @ColumnInfo(name = "usuario_id") val usuarioId: Int,
    @ColumnInfo(name = "trabajador_id") val trabajadorId: Int?,
    @ColumnInfo(name = "cuadrilla_id") val cuadrillaId: Int?,
    @ColumnInfo(name = "cuenta_contrato") val cuentaContrato: String,
    val aviso: String,
    val tipo: String,
    val fecha: String?,
    val hora: String?,
    @ColumnInfo(name = "fecha_ejecucion") val fechaEjecucion: String?,
    @ColumnInfo(name = "hora_ejecucion") val horaEjecucion: String?,
    val direccion: String?,
    val localidad: String?,
    val medidor: String?,
    @ColumnInfo(name = "coordenada_x") val coordenadaX: String?,
    @ColumnInfo(name = "coordenada_y") val coordenadaY: String?,
    val accion: String?,
    @ColumnInfo(name = "estado_plataforma") val estadoPlataforma: String?,
    @ColumnInfo(name = "estado_respuesta") val estadoRespuesta: String?,
    val resultado: String?,
    @ColumnInfo(name = "motivo_fallo_id") val motivoFalloId: Int?,
    @ColumnInfo(name = "observacion_fallo") val observacionFallo: String?,
    @ColumnInfo(name = "lectura_medidor") val lecturaMedidor: String?,
    @ColumnInfo(name = "numero_sello") val numeroSello: String?,
    @ColumnInfo(name = "evidencia_fotografica") val evidenciaFotografica: Boolean?,
    @ColumnInfo(name = "cuadrilla_nombre") val cuadrillaNombre: String?,
    @ColumnInfo(name = "cuadrilla_lider_id") val cuadrillaLiderId: Int?,
    @ColumnInfo(name = "cuadrilla_lider_nombre") val cuadrillaLiderNombre: String?,
    @ColumnInfo(name = "estado_sync") val estadoSync: String = EstadoSync.SINCRONIZADO
)
