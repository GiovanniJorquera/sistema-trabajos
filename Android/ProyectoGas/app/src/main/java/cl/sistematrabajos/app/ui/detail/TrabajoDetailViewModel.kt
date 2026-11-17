package cl.sistematrabajos.app.ui.detail

import android.database.sqlite.SQLiteException
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.MotivoFalloEntity
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

@OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
class TrabajoDetailViewModel(
    private val trabajosRepository: TrabajosRepository,
    trabajoId: Int
) : ViewModel() {

    val trabajo: StateFlow<Trabajo?> = trabajosRepository.observarTrabajo(trabajoId)
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    val motivosFallo: StateFlow<List<MotivoFalloEntity>> = trabajo
        .filterNotNull()
        .flatMapLatest { item -> trabajosRepository.observarMotivosFallo(item.tipo.uppercase()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _isSaving = MutableStateFlow(false)
    val isSaving: StateFlow<Boolean> = _isSaving.asStateFlow()

    private val _feedbackMessage = MutableStateFlow<String?>(null)
    val feedbackMessage: StateFlow<String?> = _feedbackMessage.asStateFlow()

    fun guardarResultado(
        resultado: String,
        lecturaMedidor: String,
        numeroSello: String,
        motivoFalloId: Int?,
        observacionFallo: String,
        latitud: Double,
        longitud: Double
    ) {
        val trabajoActual = trabajo.value ?: return
        val lecturaNormalizada = lecturaMedidor.trim()
        val selloNormalizado = numeroSello.trim()
        val observacionNormalizada = observacionFallo.trim()

        if (resultado == "COMPLETADO" &&
            (lecturaNormalizada.isEmpty() || selloNormalizado.isEmpty())
        ) {
            _feedbackMessage.value = "Ingresa la lectura del medidor y el número de sello."
            return
        }
        if (resultado == "FALLIDO" && motivoFalloId == null) {
            _feedbackMessage.value = "Selecciona un motivo de fallo."
            return
        }
        if (observacionNormalizada.length > 255) {
            _feedbackMessage.value = "La observación no puede superar 255 caracteres."
            return
        }
        if (latitud !in -90.0..90.0 || longitud !in -180.0..180.0) {
            _feedbackMessage.value = "No se obtuvo una ubicación GPS válida."
            return
        }

        viewModelScope.launch {
            _isSaving.value = true
            _feedbackMessage.value = null
            try {
                val fechaHora = LocalDateTime.now()
                val fecha = fechaHora.format(DateTimeFormatter.ISO_LOCAL_DATE)
                val hora = fechaHora.format(DateTimeFormatter.ofPattern("HH:mm:ss"))

                trabajosRepository.guardarResultadoLocal(
                    trabajoId = trabajoActual.id,
                    resultado = resultado,
                    motivoFalloId = if (resultado == "FALLIDO") motivoFalloId else null,
                    observacionFallo = if (resultado == "FALLIDO") observacionNormalizada.ifEmpty { null } else null,
                    lecturaMedidor = if (resultado == "COMPLETADO") lecturaNormalizada else null,
                    numeroSello = if (resultado == "COMPLETADO") selloNormalizado else null,
                    coordenadaX = longitud,
                    coordenadaY = latitud,
                    fechaEjecucion = fecha,
                    horaEjecucion = hora
                )
                _feedbackMessage.value = "Resultado guardado en el dispositivo y en cola para sincronizar."
            } catch (error: SQLiteException) {
                _feedbackMessage.value = "No se pudo guardar el resultado localmente: ${error.message.orEmpty()}"
            } catch (error: IllegalStateException) {
                _feedbackMessage.value = error.message ?: "No se pudo guardar el resultado."
            } finally {
                _isSaving.value = false
            }
        }
    }

    fun limpiarMensaje() {
        _feedbackMessage.value = null
    }

    fun mostrarMensaje(mensaje: String) {
        _feedbackMessage.value = mensaje
    }
}
