package cl.sistematrabajos.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import cl.sistematrabajos.app.model.Trabajo

@Entity(tableName = "trabajos")
data class TrabajoEntity(
    @PrimaryKey val id: Int,
    val cuentaContrato: String,
    val aviso: String,
    val fecha: String,
    val hora: String?,
    val tipo: String, // CORTE o REPOSICION
    val accion: String?,
    val cuadrillaId: Int?,
    val nombreCuadrilla: String?,
    val estadoPlataforma: String?,
    val estadoRespuesta: String?,
    val resultado: String?, // PENDIENTE, COMPLETADO, FALLIDO
    val direccion: String?,
    val localidad: String?,
    val medidor: String?,
    val coordenadaX: String?,
    val coordenadaY: String?,
    val lecturaMedidor: String? = null,
    val numeroSello: String? = null,
    val motivoFalloCodigo: String? = null,
    val observacionFallo: String? = null,
    val pendienteSincronizacion: Boolean = false
) {
    fun toDomain(): Trabajo = Trabajo(
        id = id,
        cuentaContrato = cuentaContrato,
        aviso = aviso,
        fecha = fecha,
        hora = hora,
        tipo = tipo,
        accion = accion,
        cuadrillaId = cuadrillaId,
        nombreCuadrilla = nombreCuadrilla,
        estadoPlataforma = estadoPlataforma,
        estadoRespuesta = estadoRespuesta,
        resultado = resultado,
        direccion = direccion,
        localidad = localidad,
        medidor = medidor,
        coordenadaX = coordenadaX,
        coordenadaY = coordenadaY
    )

    companion object {
        fun fromDomain(trabajo: Trabajo): TrabajoEntity = TrabajoEntity(
            id = trabajo.id,
            cuentaContrato = trabajo.cuentaContrato,
            aviso = trabajo.aviso,
            fecha = trabajo.fecha,
            hora = trabajo.hora,
            tipo = trabajo.tipo,
            accion = trabajo.accion,
            cuadrillaId = trabajo.cuadrillaId,
            nombreCuadrilla = trabajo.nombreCuadrilla,
            estadoPlataforma = trabajo.estadoPlataforma,
            estadoRespuesta = trabajo.estadoRespuesta,
            resultado = trabajo.resultado,
            direccion = trabajo.direccion,
            localidad = trabajo.localidad,
            medidor = trabajo.medidor,
            coordenadaX = trabajo.coordenadaX,
            coordenadaY = trabajo.coordenadaY
        )
    }
}
