package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.data.local.EstadoSync
import cl.sistematrabajos.app.data.local.MotivoFalloDao
import cl.sistematrabajos.app.data.local.MotivoFalloEntity
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.data.local.TrabajoDao
import cl.sistematrabajos.app.data.local.TrabajoEntity
import cl.sistematrabajos.app.data.sync.SyncWorkScheduler
import cl.sistematrabajos.app.model.AsignacionDto
import cl.sistematrabajos.app.model.MotivoFalloDto
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import java.io.IOException

class TrabajosRepository(
    private val apiService: ApiService,
    private val tokenManager: TokenManager,
    private val trabajoDao: TrabajoDao,
    private val motivoFalloDao: MotivoFalloDao,
    private val syncWorkScheduler: SyncWorkScheduler
) {
    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    fun observarTrabajos(): Flow<List<Trabajo>> =
        tokenManager.usuarioIdFlow.flatMapLatest { usuarioId ->
            if (usuarioId == null) {
                flowOf(emptyList())
            } else {
                trabajoDao.observarTodos(usuarioId).map { asignaciones ->
                    asignaciones.map(TrabajoEntity::toTrabajo)
                }
            }
        }

    @OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
    fun observarTrabajo(id: Int): Flow<Trabajo?> =
        tokenManager.usuarioIdFlow.flatMapLatest { usuarioId ->
            if (usuarioId == null) {
                flowOf(null)
            } else {
                trabajoDao.observarPorId(id, usuarioId).map { it?.toTrabajo() }
            }
        }

    fun observarMotivosFallo(ambito: String): Flow<List<MotivoFalloEntity>> =
        motivoFalloDao.observarPorAmbito(ambito)

    suspend fun actualizarDesdeServidor(): NetworkResult<Unit> {
        try {
            val usuarioId = tokenManager.usuarioIdFlow.firstOrNull()
                ?: return NetworkResult.Unauthorized
            syncWorkScheduler.encolar()

            val asignacionesResponse = apiService.getMisAsignaciones(incluirEjecutados = true)
            if (!asignacionesResponse.isSuccessful) {
                return asignacionesResponse.toNetworkError("No se pudieron cargar las asignaciones")
            }
            val asignaciones = asignacionesResponse.body()
                ?: return NetworkResult.Error("El servidor devolvió asignaciones vacías")
            if (!asignaciones.success) {
                return NetworkResult.Error("No se pudieron cargar las asignaciones")
            }
            trabajoDao.guardarAsignacionesSinReemplazarPendientes(
                asignaciones.data.map { it.toEntity(usuarioId) },
                usuarioId
            )

            val motivosResponse = apiService.getMotivosFallo()
            if (!motivosResponse.isSuccessful) {
                return motivosResponse.toNetworkError("No se pudo actualizar el catálogo de motivos")
            }
            val motivos = motivosResponse.body()
                ?: return NetworkResult.Error("El servidor devolvió un catálogo vacío")
            if (!motivos.success) {
                return NetworkResult.Error("No se pudo actualizar el catálogo de motivos")
            }
            motivoFalloDao.reemplazarCatalogo(motivos.data.map(MotivoFalloDto::toEntity))
            return NetworkResult.Success(Unit)
        } catch (_: IOException) {
            return NetworkResult.NetworkError
        } catch (error: DatosAsignacionInvalidos) {
            return NetworkResult.Error(error.message ?: "El servidor devolvió una asignación inválida")
        }
    }

    suspend fun guardarResultadoLocal(
        trabajoId: Int,
        resultado: String,
        motivoFalloId: Int?,
        observacionFallo: String?,
        lecturaMedidor: String?,
        numeroSello: String?,
        coordenadaX: Double,
        coordenadaY: Double,
        fechaEjecucion: String,
        horaEjecucion: String
    ) {
        val usuarioId = tokenManager.usuarioIdFlow.firstOrNull()
            ?: throw IllegalStateException("No hay un usuario autenticado para guardar el cierre")
        val actualizados = trabajoDao.guardarResultadoLocal(
            trabajoId = trabajoId,
            resultado = resultado,
            motivoFalloId = motivoFalloId,
            observacionFallo = observacionFallo,
            lecturaMedidor = lecturaMedidor,
            numeroSello = numeroSello,
            coordenadaX = coordenadaX.toString(),
            coordenadaY = coordenadaY.toString(),
            fechaEjecucion = fechaEjecucion,
            horaEjecucion = horaEjecucion,
            usuarioId = usuarioId
        )
        check(actualizados == 1) { "El trabajo ya no está disponible en la base local" }
        syncWorkScheduler.encolar()
    }
}

private fun TrabajoEntity.toTrabajo() = Trabajo(
    id = id,
    cuentaContrato = cuentaContrato,
    aviso = aviso,
    fecha = fecha,
    hora = hora,
    tipo = tipo,
    accion = accion,
    cuadrillaId = cuadrillaId,
    nombreCuadrilla = cuadrillaNombre,
    estadoPlataforma = estadoPlataforma,
    estadoRespuesta = estadoRespuesta,
    resultado = resultado,
    direccion = direccion,
    localidad = localidad,
    medidor = medidor,
    coordenadaX = coordenadaX,
    coordenadaY = coordenadaY,
    motivoFalloId = motivoFalloId,
    observacionFallo = observacionFallo,
    lecturaMedidor = lecturaMedidor,
    numeroSello = numeroSello,
    estadoSync = estadoSync
)

private fun AsignacionDto.toEntity(usuarioId: Int): TrabajoEntity {
    val contrato = cuentaContrato?.takeIf(String::isNotBlank)
        ?: throw DatosAsignacionInvalidos("Una asignación no contiene cuenta de contrato.")
    val avisoTrabajo = aviso?.takeIf(String::isNotBlank)
        ?: throw DatosAsignacionInvalidos("Una asignación no contiene número de aviso.")
    if (tipo.isBlank()) {
        throw DatosAsignacionInvalidos("Una asignación no contiene tipo de trabajo.")
    }

    return TrabajoEntity(
        id = id,
        usuarioId = usuarioId,
        trabajadorId = trabajadorId,
        cuadrillaId = cuadrillaId,
        cuentaContrato = contrato,
        aviso = avisoTrabajo,
        tipo = tipo,
        fecha = fecha,
        hora = hora,
        fechaEjecucion = if (resultado.equals("COMPLETADO", true) || resultado.equals("FALLIDO", true)) fecha else null,
        horaEjecucion = if (resultado.equals("COMPLETADO", true) || resultado.equals("FALLIDO", true)) hora else null,
        direccion = direccion,
        localidad = localidad,
        medidor = medidor,
        coordenadaX = coordenadaX,
        coordenadaY = coordenadaY,
        accion = accion,
        estadoPlataforma = estadoPlataforma,
        estadoRespuesta = estadoRespuesta,
        resultado = resultado,
        motivoFalloId = motivoFalloId,
        observacionFallo = observacionFallo,
        lecturaMedidor = lecturaMedidor,
        numeroSello = numeroSello,
        evidenciaFotografica = evidenciaFotografica,
        cuadrillaNombre = cuadrillaNombre,
        cuadrillaLiderId = cuadrillaLiderId,
        cuadrillaLiderNombre = cuadrillaLiderNombre,
        estadoSync = EstadoSync.SINCRONIZADO
    )
}

private fun MotivoFalloDto.toEntity() = MotivoFalloEntity(
    id = id,
    codigo = codigo,
    descripcion = descripcion,
    aplicaA = aplicaA,
    requiereFoto = requiereFoto,
    activo = activo
)

private fun <T> retrofit2.Response<T>.toNetworkError(message: String): NetworkResult<Nothing> =
    when (code()) {
        401 -> NetworkResult.Unauthorized
        else -> NetworkResult.Error("Error del servidor (${code()}): $message", code())
    }

private class DatosAsignacionInvalidos(message: String) : Exception(message)
