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
            val sdf = SimpleDateFormat("EEEE, dd 'de' MMMM 'de' yyyy", Locale("es"))
            return sdf.format(Date())
        }

    init {
        cargarResumen()
    }

    fun cargarResumen() {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.getTrabajos()) {
                is NetworkResult.Success -> {
                    _trabajosPendientes.value = result.data
                    val primeraCuadrilla = result.data.firstOrNull { !it.nombreCuadrilla.isNullOrBlank() }?.nombreCuadrilla
                        ?: result.data.firstOrNull { it.cuadrillaId != null }?.let { t ->
                            if (t.cuadrillaId == 1) "Cuadrilla 1 (Jose Basualto)"
                            else if (t.cuadrillaId == 2) "Cuadrilla 2 (Maria Pezo)"
                            else "Cuadrilla #${t.cuadrillaId}"
                        }
                    if (primeraCuadrilla != null) {
                        launch { authRepository.updateCuadrillaNombre(primeraCuadrilla) }
                    }
                }
                is NetworkResult.Error -> {
                    _errorMessage.value = result.message
                }
                is NetworkResult.NetworkError -> {
                    _errorMessage.value = "Error de conexión al cargar trabajos"
                }
                is NetworkResult.Unauthorized -> {
                    authRepository.logout()
                }
                else -> {}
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
