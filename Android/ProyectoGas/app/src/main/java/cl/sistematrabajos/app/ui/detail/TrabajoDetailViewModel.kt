package cl.sistematrabajos.app.ui.detail

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.EmptyCierreQueueStore
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.location.LocationProvider
import cl.sistematrabajos.app.location.LocationCapture
import cl.sistematrabajos.app.location.GpsFailure
import kotlinx.coroutines.CancellationException
import cl.sistematrabajos.app.media.PhotoCompressor
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import cl.sistematrabajos.app.sync.NoOpSyncScheduler
import cl.sistematrabajos.app.sync.SyncScheduler
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.Instant
import java.util.UUID

data class AccionOpcion(
    val label: String,
    val resultado: String
)

object AccionesCatalogo {
    fun accionesParaTipo(tipo: String): List<AccionOpcion> {
        return when (tipo.trim().uppercase()) {
            "LECTURA" -> listOf(
                AccionOpcion("LECTURA EFECTIVA", "COMPLETADO"),
                AccionOpcion("CASA CERRADA", "FALLIDO"),
                AccionOpcion("SIN ACCESO", "FALLIDO"),
                AccionOpcion("MEDIDOR ILEGIBLE", "FALLIDO"),
                AccionOpcion("SIN MEDIDOR", "FALLIDO"),
                AccionOpcion("OBSTACULO / PELIGRO", "FALLIDO")
            )
            "CORTE" -> listOf(
                AccionOpcion("DESCONEXION REALIZADA CON CAJA", "COMPLETADO"),
                AccionOpcion("DESCONEXION REALIZADA CON SELLO", "COMPLETADO"),
                AccionOpcion("CASA CERRADA", "FALLIDO"),
                AccionOpcion("SIN ACCESO", "FALLIDO")
            )
            "REPOSICION", "REPOSICIÓN" -> listOf(
                AccionOpcion("CONEXION REALIZADA", "COMPLETADO"),
                AccionOpcion("CONEXION REALIZADA PAGO EN TERRENO", "COMPLETADO"),
                AccionOpcion("CASA CERRADA", "FALLIDO"),
                AccionOpcion("SIN ACCESO", "FALLIDO")
            )
            else -> listOf(
                AccionOpcion("COMPLETADO", "COMPLETADO"),
                AccionOpcion("FALLIDO", "FALLIDO")
            )
        }
    }
}

data class ClosureFormState(
    val fotoPath: String? = null,
    val ocrSugerido: String? = null,
    val indiceConsumo: String = "",
    val corregidoPorTrabajador: Boolean = false,
    val medidorCoincide: Boolean? = null,
    val medidorReal: String = "",
    val accionSeleccionada: String = "",
    val numeroSello: String = "",
    val validationErrors: List<String> = emptyList()
)

data class CierreBorrador(
    val clientEventId: String,
    val trabajoId: Int,
    val cerradoEn: String,
    val gpsLat: Double,
    val gpsLng: Double,
    val gpsAgeMs: Long,
    val gpsAccuracyMeters: Float?,
    val gpsStored: Boolean,
    val fotoPath: String,
    val indiceConsumo: String?,
    val indiceOcrSugerido: String?,
    val corregidoPorTrabajador: Boolean,
    val medidorDetectado: String?,
    val hayDiscrepanciaMedidor: Boolean,
    val accion: String,
    val resultado: String,
    val numeroSello: String?
)

class TrabajoDetailViewModel(
    private val trabajosRepository: TrabajosRepository,
    private val trabajoId: Int,
    private val locationProvider: LocationProvider,
    private val photoCompressor: PhotoCompressor = object : PhotoCompressor {
        override suspend fun compressToJpeg(sourcePath: String, maxDimensionPx: Int, quality: Int) = sourcePath
    },
    private val cierreQueueStore: CierreQueueStore = EmptyCierreQueueStore,
    private val syncScheduler: SyncScheduler = NoOpSyncScheduler,
    private val nowIsoProvider: () -> String = { Instant.now().toString() },
    private val uuidProvider: () -> String = { UUID.randomUUID().toString() }
) : ViewModel() {

    private val _trabajo = MutableStateFlow<Trabajo?>(null)
    val trabajo: StateFlow<Trabajo?> = _trabajo.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _isSubmitting = MutableStateFlow(false)
    val isSubmitting: StateFlow<Boolean> = _isSubmitting.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    private val _accionesDisponibles = MutableStateFlow<List<AccionOpcion>>(emptyList())
    val accionesDisponibles: StateFlow<List<AccionOpcion>> = _accionesDisponibles.asStateFlow()

    private val _formState = MutableStateFlow(ClosureFormState())
    val formState: StateFlow<ClosureFormState> = _formState.asStateFlow()

    private val _cierreConfirmado = MutableStateFlow<CierreBorrador?>(null)
    val cierreConfirmado: StateFlow<CierreBorrador?> = _cierreConfirmado.asStateFlow()

    init {
        cargarDetalle()
    }

    fun cargarDetalle() {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.getTrabajoById(trabajoId)) {
                is NetworkResult.Success -> {
                    val encontrado = result.data
                    _trabajo.value = encontrado
                    val acciones = AccionesCatalogo.accionesParaTipo(encontrado.tipo)
                    _accionesDisponibles.value = acciones
                    _formState.update { current ->
                        current.copy(
                            accionSeleccionada = current.accionSeleccionada.ifBlank {
                                acciones.firstOrNull()?.label ?: ""
                            }
                        )
                    }
                }
                is NetworkResult.Error -> {
                    _errorMessage.value = result.message
                }
                is NetworkResult.NetworkError -> {
                    _errorMessage.value = "Sin conexión para cargar el detalle del trabajo"
                }
                else -> {
                    _errorMessage.value = "Error al cargar detalle"
                }
            }
            _isLoading.value = false
        }
    }

    fun onPhotoCaptured(photoPath: String, ocrSuggested: String?) {
        _formState.update { current ->
            val nuevoIndice = ocrSuggested ?: current.indiceConsumo
            current.copy(
                fotoPath = photoPath,
                ocrSugerido = ocrSuggested,
                indiceConsumo = nuevoIndice,
                corregidoPorTrabajador = ocrSuggested != null && nuevoIndice != ocrSuggested,
                validationErrors = emptyList()
            )
        }
    }

    fun onIndiceConsumoChanged(valor: String) {
        _formState.update { current ->
            current.copy(
                indiceConsumo = valor,
                corregidoPorTrabajador = current.ocrSugerido != null && valor != current.ocrSugerido,
                validationErrors = emptyList()
            )
        }
    }

    fun onMedidorCoincideChanged(coincide: Boolean) {
        _formState.update { current ->
            current.copy(
                medidorCoincide = coincide,
                validationErrors = emptyList()
            )
        }
    }

    fun onMedidorRealChanged(medidor: String) {
        _formState.update { current ->
            current.copy(
                medidorReal = medidor,
                validationErrors = emptyList()
            )
        }
    }

    fun onAccionSelected(accionLabel: String) {
        _formState.update { current ->
            current.copy(
                accionSeleccionada = accionLabel,
                validationErrors = emptyList()
            )
        }
    }

    fun onNumeroSelloChanged(sello: String) {
        _formState.update { current ->
            current.copy(
                numeroSello = sello,
                validationErrors = emptyList()
            )
        }
    }

    fun confirmarCierre(): Boolean {
        val currentTrabajo = _trabajo.value ?: return false
        val state = _formState.value
        val errors = mutableListOf<String>()

        if (state.fotoPath.isNullOrBlank()) {
            errors.add("La fotografía de evidencia es obligatoria.")
        }

        val accionObj = _accionesDisponibles.value.find { it.label == state.accionSeleccionada }
        if (accionObj == null) {
            errors.add("Debes seleccionar una acción ejecutada.")
        }

        val tipoUpper = currentTrabajo.tipo.trim().uppercase()
        val indiceTrimmed = state.indiceConsumo.trim()
        if (tipoUpper == "LECTURA" && state.accionSeleccionada == "LECTURA EFECTIVA") {
            if (indiceTrimmed.isEmpty() || !indiceTrimmed.all { it.isDigit() }) {
                errors.add("El índice de consumo (dígitos enteros) es obligatorio para Lectura Efectiva.")
            }
        } else if (indiceTrimmed.isNotEmpty() && !indiceTrimmed.all { it.isDigit() }) {
            errors.add("El índice de consumo debe contener solo dígitos enteros.")
        }

        val medidorSistema = currentTrabajo.medidor?.trim().orEmpty()
        val medidorRealTrimmed = state.medidorReal.trim()
        val esSinMedidor = state.accionSeleccionada == "SIN MEDIDOR"

        if (medidorSistema.isNotEmpty()) {
            when (state.medidorCoincide) {
                null -> errors.add("Confirma si el medidor físico coincide con $medidorSistema.")
                false -> if (medidorRealTrimmed.isEmpty() && !esSinMedidor) {
                    errors.add("Ingresa el número de medidor real detectado en terreno.")
                }
                true -> Unit
            }
        } else if (medidorRealTrimmed.isEmpty() && !esSinMedidor) {
            errors.add("Ingresa el número de medidor físico para enriquecer el catastro.")
        }

        if (errors.isNotEmpty()) {
            _formState.update { it.copy(validationErrors = errors) }
            return false
        }

        val hayDiscrepancia = if (medidorSistema.isNotEmpty()) {
            state.medidorCoincide == false
        } else {
            medidorRealTrimmed.isNotEmpty()
        }

        val medidorDetectado = when {
            medidorSistema.isNotEmpty() && state.medidorCoincide == true -> medidorSistema
            medidorRealTrimmed.isNotEmpty() -> medidorRealTrimmed
            else -> null
        }

        val selloFinal = if (tipoUpper == "CORTE") {
            state.numeroSello.trim().ifBlank { null }
        } else {
            null
        }

        val rawPhotoPath = state.fotoPath!!
        val clientEventId = uuidProvider()
        val cerradoEn = nowIsoProvider()

        viewModelScope.launch {
            _isSubmitting.value = true
            try {
                val gps = when (val capture = locationProvider.capture()) {
                    is LocationCapture.Fix -> capture.coordinates
                    is LocationCapture.Unavailable -> {
                        val message = when (capture.reason) {
                            GpsFailure.PERMISSION -> "Concede permiso de ubicación para registrar el Cierre."
                            GpsFailure.DISABLED -> "Activa la ubicación del dispositivo e intenta nuevamente."
                            GpsFailure.NO_RECENT_FIX -> "No se pudo obtener la ubicación GPS reciente. Busca señal e intenta nuevamente."
                        }
                        _formState.update { it.copy(validationErrors = listOf(message)) }
                        return@launch
                    }
                }

                val compressedPath = photoCompressor.compressToJpeg(rawPhotoPath)

                val entity = CierrePendienteEntity(
                    clientEventId = clientEventId,
                    trabajoId = currentTrabajo.id,
                    cerradoEn = cerradoEn,
                    gpsLat = gps.lat,
                    gpsLng = gps.lng,
                    indiceConsumo = indiceTrimmed.ifBlank { null },
                    indiceOcrSugerido = state.ocrSugerido,
                    corregidoPorTrabajador = state.corregidoPorTrabajador,
                    medidorDetectado = medidorDetectado,
                    hayDiscrepanciaMedidor = hayDiscrepancia,
                    accion = accionObj!!.label,
                    resultado = accionObj.resultado,
                    numeroSello = selloFinal,
                    fotoLocalPath = compressedPath,
                    synced = false
                )

                cierreQueueStore.enqueue(entity)
                trabajosRepository.marcarCerradoLocalmente(
                    trabajoId = currentTrabajo.id,
                    accion = accionObj.label,
                    resultado = accionObj.resultado
                )
                syncScheduler.scheduleSync()

                _cierreConfirmado.value = CierreBorrador(
                    clientEventId = clientEventId,
                    trabajoId = currentTrabajo.id,
                    cerradoEn = cerradoEn,
                    gpsLat = gps.lat,
                    gpsLng = gps.lng,
                    gpsAgeMs = gps.ageMs,
                    gpsAccuracyMeters = gps.accuracyMeters,
                    gpsStored = gps.stored,
                    fotoPath = compressedPath,
                    indiceConsumo = entity.indiceConsumo,
                    indiceOcrSugerido = entity.indiceOcrSugerido,
                    corregidoPorTrabajador = entity.corregidoPorTrabajador,
                    medidorDetectado = entity.medidorDetectado,
                    hayDiscrepanciaMedidor = entity.hayDiscrepanciaMedidor,
                    accion = entity.accion,
                    resultado = entity.resultado,
                    numeroSello = entity.numeroSello
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _formState.update {
                    it.copy(
                        validationErrors = listOf(
                            "Error al preparar el cierre offline: ${e.message ?: "error desconocido"}"
                        )
                    )
                }
            } finally {
                _isSubmitting.value = false
            }
        }
        return true
    }
}
