package cl.sistematrabajos.app.ui.trabajos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

@OptIn(kotlinx.coroutines.ExperimentalCoroutinesApi::class)
class TrabajosViewModel(
    private val authRepository: AuthRepository,
    private val trabajosRepository: TrabajosRepository
) : ViewModel() {

    private val tipoFiltro = MutableStateFlow<String?>(null)
    val trabajos: StateFlow<List<Trabajo>> = tipoFiltro
        .flatMapLatest { tipo ->
            trabajosRepository.observarTrabajos().map { lista ->
                lista.filter { tipo == null || it.tipo.equals(tipo, ignoreCase = true) }
            }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()
    private var actualizacionIniciada = false

    fun cargarTrabajos(tipoFiltro: String? = null) {
        this.tipoFiltro.value = tipoFiltro
        if (actualizacionIniciada) return
        actualizacionIniciada = true
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.actualizarDesdeServidor()) {
                is NetworkResult.Success -> Unit
                is NetworkResult.Error -> _errorMessage.value = result.message
                is NetworkResult.NetworkError -> _errorMessage.value =
                    "Sin conexión. Se muestran los trabajos guardados en el dispositivo."
                is NetworkResult.Unauthorized -> authRepository.logout()
                else -> Unit
            }
            _isLoading.value = false
        }
    }
}
