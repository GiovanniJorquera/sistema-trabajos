package cl.sistematrabajos.app.data.repository

import android.content.Context
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.entity.EvidenciaSyncEntity
import cl.sistematrabajos.app.data.local.entity.MotivoFalloEntity
import cl.sistematrabajos.app.data.local.entity.ResultadoSyncEntity
import cl.sistematrabajos.app.data.local.entity.TrabajoEntity
import cl.sistematrabajos.app.data.sync.SyncTrabajosWorker
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.firstOrNull
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class TrabajosRepository(
    private val apiService: ApiService,
    private val database: AppDatabase,
    private val context: Context
) {

    /**
     * Consulta trabajos bajo estrategia Offline-First:
     * Intenta refrescar desde el backend (mis-asignaciones y catálogo) y almacenar en Room.
     * Si no hay conectividad, retorna de inmediato los datos cacheados localmente.
     */
    suspend fun getTrabajos(tipo: String? = null, fecha: String? = null): NetworkResult<List<Trabajo>> {
        // 1. Intentar refresco remoto
        try {
            // Descargar catálogo de motivos de fallo con fallback local a semillas
            try {
                val catRes = apiService.getMotivosFallo()
                if (catRes.isSuccessful && catRes.body()?.success == true) {
                    val motivosEntities = catRes.body()!!.data.map { MotivoFalloEntity.fromDto(it) }
                    database.motivoFalloDao().insertAll(motivosEntities)
                }
            } catch (_: Exception) {}

            val motivosLocales = database.motivoFalloDao().getAllActivosFlow().firstOrNull()
            if (motivosLocales.isNullOrEmpty()) {
                database.motivoFalloDao().insertAll(getSeedMotivos())
            }

            // Descargar asignaciones de la cuadrilla
            var trabajosRemotos: List<Trabajo>? = null
            try {
                val response = apiService.getMisAsignaciones(fecha)
                if (response.isSuccessful && response.body()?.success == true) {
                    trabajosRemotos = response.body()!!.data
                } else if (response.code() == 401) {
                    return NetworkResult.Unauthorized
                }
            } catch (_: Exception) {}

            // Fallback de compatibilidad: si /mis-asignaciones aún no está desplegado en el backend remoto (404), usar /api/trabajos
            if (trabajosRemotos.isNullOrEmpty()) {
                try {
                    val fallbackRes = apiService.getTrabajos(tipo = tipo)
                    if (fallbackRes.isSuccessful && fallbackRes.body()?.success == true) {
                        trabajosRemotos = fallbackRes.body()!!.data
                    } else if (fallbackRes.code() == 401) {
                        return NetworkResult.Unauthorized
                    }
                } catch (_: Exception) {}
            }

            if (!trabajosRemotos.isNullOrEmpty()) {
                val entities = trabajosRemotos.map { TrabajoEntity.fromDomain(it) }
                database.trabajoDao().insertAll(entities)
            }
        } catch (_: Exception) {
            // Operación offline: continuamos con la base de datos local
        }

        // 2. Leer desde persistencia local Room
        return try {
            val localFlow = if (!tipo.isNullOrBlank()) {
                database.trabajoDao().getTrabajosByTipoFlow(tipo)
            } else {
                database.trabajoDao().getAllTrabajosFlow()
            }
            val localEntities = localFlow.firstOrNull() ?: emptyList()
            val domainTrabajos = localEntities.map { it.toDomain() }

            NetworkResult.Success(domainTrabajos)
        } catch (e: Exception) {
            NetworkResult.Error("Error al consultar trabajos locales: ${e.message}")
        }
    }

    /**
     * Obtiene el detalle persistido de un trabajo desde Room.
     */
    suspend fun getTrabajoDetalle(id: Int): TrabajoEntity? {
        return database.trabajoDao().getTrabajoById(id)
    }

    /**
     * Catálogo reactivo de motivos de fallo filtrados por tipo de trabajo.
     */
    fun getMotivosFalloFlow(tipo: String): Flow<List<MotivoFalloEntity>> {
        return database.motivoFalloDao().getByTipoFlow(tipo)
    }

    /**
     * Registra localmente la resolución de un trabajo (COMPLETADO o FALLIDO),
     * encola el resultado y las evidencias en Room y despacha la sincronización oportunista.
     */
    suspend fun registrarResolucion(
        trabajoId: Int,
        resultado: String, // "COMPLETADO" o "FALLIDO"
        lecturaMedidor: String? = null,
        numeroSello: String? = null,
        motivoFalloCodigo: String? = null,
        observacionFallo: String? = null,
        archivoFoto: File? = null,
        tipoEvidencia: String = "OTRO",
        latitud: Double? = null,
        longitud: Double? = null
    ): Boolean {
        val nowIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).format(Date())

        // 1. Obtener descripción del motivo si aplica
        var accionTexto = resultado
        if (resultado == "FALLIDO" && !motivoFalloCodigo.isNullOrBlank()) {
            val motivoEntity = database.motivoFalloDao().getByCodigo(motivoFalloCodigo)
            accionTexto = motivoEntity?.descripcion ?: motivoFalloCodigo
        }

        // 2. Actualizar estado local en Room para feedback inmediato en UI
        database.trabajoDao().marcarResultadoLocal(
            trabajoId = trabajoId,
            resultado = resultado,
            accion = accionTexto,
            lecturaMedidor = lecturaMedidor,
            numeroSello = numeroSello,
            motivoFallo = motivoFalloCodigo,
            observacionFallo = observacionFallo
        )

        // 3. Encolar resultado en cola local de sincronización en lote
        database.resultadoSyncDao().insert(
            ResultadoSyncEntity(
                trabajoId = trabajoId,
                resultado = resultado,
                lecturaMedidor = lecturaMedidor,
                numeroSello = numeroSello,
                motivoFallo = motivoFalloCodigo,
                observacionFallo = observacionFallo,
                latitud = latitud,
                longitud = longitud,
                timestampTerreno = nowIso,
                sincronizado = false
            )
        )

        // 4. Encolar evidencia fotográfica si fue adjuntada
        if (archivoFoto != null && archivoFoto.exists()) {
            database.evidenciaSyncDao().insert(
                EvidenciaSyncEntity(
                    trabajoId = trabajoId,
                    tipoEvidencia = tipoEvidencia,
                    rutaLocal = archivoFoto.absolutePath,
                    latitud = latitud,
                    longitud = longitud,
                    timestamp = nowIso,
                    sincronizado = false
                )
            )
        }

        // 5. Disparar WorkManager reactivo
        SyncTrabajosWorker.ejecutarSincronizacionInmediata(context)

        return true
    }

    private fun getSeedMotivos(): List<MotivoFalloEntity> = listOf(
        MotivoFalloEntity(1, "SIN_ACCESO", "CASA CERRADA / SIN ACCESO", "AMBOS", true, true),
        MotivoFalloEntity(2, "PERRO_BRAVO", "PRESENCIA DE PERRO BRAVO", "AMBOS", true, true),
        MotivoFalloEntity(3, "MEDIDOR_INTERIOR", "MEDIDOR AL INTERIOR SIN MORADOR", "AMBOS", true, true),
        MotivoFalloEntity(4, "CLIENTE_IMPIDE", "CLIENTE O MORADOR IMPIDE LA ACCIÓN", "AMBOS", true, true),
        MotivoFalloEntity(5, "DIRECCION_ERRONEA", "DIRECCIÓN NO EXISTE O NO CORRESPONDE", "AMBOS", true, true),
        MotivoFalloEntity(6, "INSTALACION_DEFECTUOSA", "INSTALACIÓN DEFECTUOSA O FUGA", "REPOSICION", true, true),
        MotivoFalloEntity(7, "MEDIDOR_INACCESIBLE", "MEDIDOR CUBIERTO / INACCESIBLE", "AMBOS", true, true),
        MotivoFalloEntity(8, "YA_CORTADO", "SUMINISTRO YA SE ENCUENTRA CORTADO", "CORTE", true, true),
        MotivoFalloEntity(9, "PAGO_EN_SITIO", "CLIENTE PRESENTA COMPROBANTE DE PAGO", "CORTE", true, true),
        MotivoFalloEntity(10, "OTRO_IMPEDIMENTO", "OTRO IMPEDIMENTO JUSTIFICADO", "AMBOS", true, true)
    )
}
