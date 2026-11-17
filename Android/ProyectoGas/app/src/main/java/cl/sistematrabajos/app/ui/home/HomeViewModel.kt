package cl.sistematrabajos.app.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collect
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HomeViewModel(
    private val authRepository: AuthRepository,
    private val trabajosRepository: TrabajosRepository
) : ViewModel() {

    val usuarioNombreFlow = authRepository.usuarioNombreFlow
    val cuadrillaNombreFlow = authRepository.cuadrillaNombreFlow

    private val _trabajosPendientes = MutableStateFlow<List<Trabajo>>(emptyList())
    val trabajosPendientes: StateFlow<List<Trabajo>> = _trabajosPendientes.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    val fechaActual: String
        get() {
            val sdf = SimpleDateFormat("EEEE, dd 'de' MMMM 'de' yyyy", Locale.forLanguageTag("es"))
            return sdf.format(Date())
        }

    init {
        viewModelScope.launch {
            trabajosRepository.observarTrabajos().collect { trabajos ->
                _trabajosPendientes.value = trabajos
            }
        }
        cargarResumen()
    }

    fun cargarResumen() {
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

    fun logout(onLogoutComplete: () -> Unit) {
        viewModelScope.launch {
            authRepository.logout()
            onLogoutComplete()
        }
    }
}
