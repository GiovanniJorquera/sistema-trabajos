package cl.sistematrabajos.app.ui.detail

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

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
}
