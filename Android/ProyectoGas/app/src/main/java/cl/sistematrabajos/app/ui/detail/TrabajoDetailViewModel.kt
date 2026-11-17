package cl.sistematrabajos.app.ui.detail

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.entity.MotivoFalloEntity
import cl.sistematrabajos.app.data.local.entity.TrabajoEntity
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.util.ImageCompressor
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
                    latitud = t.coordenadaY?.toDoubleOrNull(),
                    longitud = t.coordenadaX?.toDoubleOrNull()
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
