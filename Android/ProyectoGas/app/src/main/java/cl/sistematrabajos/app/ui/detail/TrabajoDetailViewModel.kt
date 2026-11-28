package cl.sistematrabajos.app.ui.detail

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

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
    val trabajoId: Int,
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
    private val trabajoId: Int
) : ViewModel() {

    private val _trabajo = MutableStateFlow<Trabajo?>(null)
    val trabajo: StateFlow<Trabajo?> = _trabajo.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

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
            when (val result = trabajosRepository.getTrabajos()) {
                is NetworkResult.Success -> {
                    val encontrado = result.data.find { it.id == trabajoId }
                    if (encontrado != null) {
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
                    } else {
                        _errorMessage.value = "No se encontró el trabajo solicitado"
                    }
                }
                is NetworkResult.Error -> {
                    _errorMessage.value = result.message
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

        _cierreConfirmado.value = CierreBorrador(
            trabajoId = currentTrabajo.id,
            fotoPath = state.fotoPath!!,
            indiceConsumo = indiceTrimmed.ifBlank { null },
            indiceOcrSugerido = state.ocrSugerido,
            corregidoPorTrabajador = state.corregidoPorTrabajador,
            medidorDetectado = medidorDetectado,
            hayDiscrepanciaMedidor = hayDiscrepancia,
            accion = accionObj!!.label,
            resultado = accionObj.resultado,
            numeroSello = selloFinal
        )
        return true
    }
}
