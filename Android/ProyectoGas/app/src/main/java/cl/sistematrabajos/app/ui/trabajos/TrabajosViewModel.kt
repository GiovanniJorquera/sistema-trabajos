package cl.sistematrabajos.app.ui.trabajos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

class TrabajosViewModel(
    private val authRepository: AuthRepository,
    private val trabajosRepository: TrabajosRepository
) : ViewModel() {

    private val _trabajos = MutableStateFlow<List<Trabajo>>(emptyList())
    val trabajos: StateFlow<List<Trabajo>> = _trabajos.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    fun cargarTrabajos(tipoFiltro: String? = null) {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.getTrabajos(tipo = tipoFiltro)) {
                is NetworkResult.Success -> {
                    _trabajos.value = result.data
                }
                is NetworkResult.Error -> {
                    _errorMessage.value = result.message
                }
                is NetworkResult.NetworkError -> {
                    _errorMessage.value = "Error de red al consultar trabajos"
                }
                is NetworkResult.Unauthorized -> {
                    authRepository.logout()
                }
                else -> {}
            }
            _isLoading.value = false
        }
    }
}
