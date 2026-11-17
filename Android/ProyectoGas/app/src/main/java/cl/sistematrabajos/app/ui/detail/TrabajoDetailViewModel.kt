package cl.sistematrabajos.app.ui.detail

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.entity.MotivoFalloEntity
import cl.sistematrabajos.app.data.local.entity.TrabajoEntity
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.util.ImageCompressor
import cl.sistematrabajos.app.util.LocationHelper
import cl.sistematrabajos.app.util.MeterOcrExtractor
import cl.sistematrabajos.app.util.OcrExtractionResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.launch
import java.io.File

class TrabajoDetailViewModel(
    private val trabajosRepository: TrabajosRepository,
    private val trabajoId: Int
) : ViewModel() {

    private val _trabajo = MutableStateFlow<TrabajoEntity?>(null)
    val trabajo: StateFlow<TrabajoEntity?> = _trabajo.asStateFlow()

    private val _motivosFallo = MutableStateFlow<List<MotivoFalloEntity>>(emptyList())
    val motivosFallo: StateFlow<List<MotivoFalloEntity>> = _motivosFallo.asStateFlow()

    private val _resultadoSeleccionado = MutableStateFlow("COMPLETADO")
    val resultadoSeleccionado: StateFlow<String> = _resultadoSeleccionado.asStateFlow()

    private val _lecturaMedidor = MutableStateFlow("")
    val lecturaMedidor: StateFlow<String> = _lecturaMedidor.asStateFlow()

    private val _numeroSello = MutableStateFlow("")
    val numeroSello: StateFlow<String> = _numeroSello.asStateFlow()

    private val _motivoFalloSeleccionado = MutableStateFlow<String?>(null)
    val motivoFalloSeleccionado: StateFlow<String?> = _motivoFalloSeleccionado.asStateFlow()

    private val _observacionFallo = MutableStateFlow("")
    val observacionFallo: StateFlow<String> = _observacionFallo.asStateFlow()

    private val _fotoUri = MutableStateFlow<Uri?>(null)
    val fotoUri: StateFlow<Uri?> = _fotoUri.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _guardando = MutableStateFlow(false)
    val guardando: StateFlow<Boolean> = _guardando.asStateFlow()

    private val _guardadoExitoso = MutableStateFlow(false)
    val guardadoExitoso: StateFlow<Boolean> = _guardadoExitoso.asStateFlow()

    private val _coordenadasCapturadas = MutableStateFlow<Pair<Double, Double>?>(null)
    val coordenadasCapturadas: StateFlow<Pair<Double, Double>?> = _coordenadasCapturadas.asStateFlow()

    private val _gpsAdvertencia = MutableStateFlow<String?>(null)
    val gpsAdvertencia: StateFlow<String?> = _gpsAdvertencia.asStateFlow()

    private val _ocrProcesando = MutableStateFlow(false)
    val ocrProcesando: StateFlow<Boolean> = _ocrProcesando.asStateFlow()

    private val _ocrSugerencia = MutableStateFlow<OcrExtractionResult?>(null)
    val ocrSugerencia: StateFlow<OcrExtractionResult?> = _ocrSugerencia.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    init {
        cargarDetalle()
    }

    fun cargarDetalle() {
        viewModelScope.launch {
            _isLoading.value = true
            val t = trabajosRepository.getTrabajoDetalle(trabajoId)
            if (t != null) {
                _trabajo.value = t
                if (!t.lecturaMedidor.isNullOrBlank()) _lecturaMedidor.value = t.lecturaMedidor
                if (!t.numeroSello.isNullOrBlank()) _numeroSello.value = t.numeroSello
                if (!t.motivoFalloCodigo.isNullOrBlank()) _motivoFalloSeleccionado.value = t.motivoFalloCodigo
                if (!t.observacionFallo.isNullOrBlank()) _observacionFallo.value = t.observacionFallo
                if (!t.resultado.isNullOrBlank() && t.resultado != "PENDIENTE") {
                    _resultadoSeleccionado.value = t.resultado
                }

                // Cargar catálogo de motivos aplicables según tipo de trabajo
                launch {
                    trabajosRepository.getMotivosFalloFlow(t.tipo).collectLatest { lista ->
                        _motivosFallo.value = lista
                    }
                }
            } else {
                _errorMessage.value = "No se encontró el trabajo solicitado"
            }
            _isLoading.value = false
        }
    }

    fun setResultado(nuevo: String) {
        _resultadoSeleccionado.value = nuevo
        _errorMessage.value = null
    }

    fun setLecturaMedidor(valor: String) {
        _lecturaMedidor.value = valor
    }

    fun setNumeroSello(valor: String) {
        _numeroSello.value = valor
    }

    fun setMotivoFallo(codigo: String?) {
        _motivoFalloSeleccionado.value = codigo
    }

    fun setObservacionFallo(valor: String) {
        _observacionFallo.value = valor
    }

    fun setFotoUri(uri: Uri?) {
        _fotoUri.value = uri
        _ocrSugerencia.value = null
    }

    fun removerFoto() {
        _fotoUri.value = null
        _ocrSugerencia.value = null
    }

    fun ejecutarOcrEnFoto(context: Context) {
        val uri = _fotoUri.value ?: return
        viewModelScope.launch {
            _ocrProcesando.value = true
            try {
                val resultado = MeterOcrExtractor.extraerDatosDesdeImagen(context, uri)
                _ocrSugerencia.value = resultado

                // Pre-llenar campos automáticamente si estaban en blanco
                if (_lecturaMedidor.value.isBlank() && resultado.posiblesLecturas.isNotEmpty()) {
                    _lecturaMedidor.value = resultado.posiblesLecturas.first()
                }
                if (_numeroSello.value.isBlank() && resultado.posiblesSellos.isNotEmpty()) {
                    _numeroSello.value = resultado.posiblesSellos.first()
                }
            } catch (e: Exception) {
                _errorMessage.value = "Error en OCR offline: ${e.message}"
            } finally {
                _ocrProcesando.value = false
            }
        }
    }

    fun aplicarLecturaOcr(valor: String) {
        _lecturaMedidor.value = valor
    }

    fun aplicarSelloOcr(valor: String) {
        _numeroSello.value = valor
    }

    fun setErrorMessage(mensaje: String?) {
        _errorMessage.value = mensaje
    }

    fun actualizarUbicacion(context: Context) {
        viewModelScope.launch {
            if (!LocationHelper.tienePermisoUbicacion(context)) {
                _gpsAdvertencia.value = "Permiso de ubicación pendiente."
                return@launch
            }
            if (!LocationHelper.isGpsHabilitado(context)) {
                _gpsAdvertencia.value = "El GPS del dispositivo está desactivado."
                return@launch
            }
            val coords = LocationHelper.obtenerCoordenadasActuales(context)
            if (coords != null) {
                _coordenadasCapturadas.value = coords
                _gpsAdvertencia.value = null
            }
        }
    }

    fun guardarResolucion(context: Context) {
        val t = _trabajo.value ?: return
        val res = _resultadoSeleccionado.value

        // Validaciones de negocio (ADR 0003)
        if (res == "FALLIDO") {
            if (_motivoFalloSeleccionado.value.isNullOrBlank()) {
                _errorMessage.value = "Debes seleccionar un motivo del catálogo para registrar fallo"
                return
            }
            val motivoObj = _motivosFallo.value.find { it.codigo == _motivoFalloSeleccionado.value }
            if (motivoObj?.requiereFoto == true && _fotoUri.value == null) {
                _errorMessage.value = "Este motivo contractual exige obligatoriamente fotografía probatoria"
                return
            }
        } else if (res == "COMPLETADO") {
            if (_lecturaMedidor.value.isBlank()) {
                _errorMessage.value = "Por favor ingresa la lectura del medidor"
                return
            }
        }

        viewModelScope.launch {
            _guardando.value = true
            _errorMessage.value = null

            try {
                // Captura / verificación de coordenadas GPS en terreno
                var coords = _coordenadasCapturadas.value
                if (coords == null && LocationHelper.tienePermisoUbicacion(context)) {
                    coords = LocationHelper.obtenerCoordenadasActuales(context)
                    if (coords != null) {
                        _coordenadasCapturadas.value = coords
                    }
                }

                val latFinal = coords?.first ?: t.coordenadaY?.toDoubleOrNull()
                val lngFinal = coords?.second ?: t.coordenadaX?.toDoubleOrNull()

                var archivoComprimido: File? = null
                val uri = _fotoUri.value
                if (uri != null) {
                    val prefijo = if (res == "COMPLETADO") "medidor" else "fallido"
                    archivoComprimido = ImageCompressor.comprimirImagen(context, uri, prefijo)
                }

                val tipoEvidencia = if (res == "COMPLETADO") "MEDIDOR" else "FACHADA"

                val exito = trabajosRepository.registrarResolucion(
                    trabajoId = t.id,
                    resultado = res,
                    lecturaMedidor = _lecturaMedidor.value.ifBlank { null },
                    numeroSello = _numeroSello.value.ifBlank { null },
                    motivoFalloCodigo = _motivoFalloSeleccionado.value,
                    observacionFallo = _observacionFallo.value.ifBlank { null },
                    archivoFoto = archivoComprimido,
                    tipoEvidencia = tipoEvidencia,
                    latitud = latFinal,
                    longitud = lngFinal
                )

                if (exito) {
                    _guardadoExitoso.value = true
                    // Refrescar estado local
                    _trabajo.value = trabajosRepository.getTrabajoDetalle(t.id)
                } else {
                    _errorMessage.value = "No se pudo registrar la resolución"
                }
            } catch (e: Exception) {
                _errorMessage.value = "Error al guardar resolución: ${e.message}"
            } finally {
                _guardando.value = false
            }
        }
    }
}
