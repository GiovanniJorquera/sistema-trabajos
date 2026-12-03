package cl.sistematrabajos.app.data.local

import androidx.room.Entity
import cl.sistematrabajos.app.model.Trabajo

@Entity(tableName = "trabajos_por_usuario", primaryKeys = ["owner", "id"])
data class TrabajoEntity(
    val owner: String,
    val id: Int,
    val cuentaContrato: String,
    val aviso: String,
    val fecha: String,
    val hora: String?,
    val tipo: String,
    val accion: String?,
    val cuadrillaId: Int?,
    val nombreCuadrilla: String?,
    val estadoPlataforma: String?,
    val estadoRespuesta: String?,
    val resultado: String?,
    val direccion: String?,
    val localidad: String?,
    val medidor: String?,
    val trabajadorId: Int?,
    val trabajadorNombre: String?,
    val esMiRuta: Boolean?,
    val updatedAtEpochMs: Long = System.currentTimeMillis()
) {
    fun toModel(): Trabajo = Trabajo(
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
        trabajadorId = trabajadorId,
        trabajadorNombre = trabajadorNombre,
        esMiRuta = esMiRuta
    )
}

fun Trabajo.toEntity(owner: String, nowEpochMs: Long = System.currentTimeMillis()): TrabajoEntity = TrabajoEntity(
    owner = owner,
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
    trabajadorId = trabajadorId,
    trabajadorNombre = trabajadorNombre,
    esMiRuta = esMiRuta,
    updatedAtEpochMs = nowEpochMs
)
