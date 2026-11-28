package cl.sistematrabajos.app.ui.login

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed class LoginUiState {
    object Idle : LoginUiState()
    object Loading : LoginUiState()
    object Success : LoginUiState()
    data class Error(val message: String) : LoginUiState()
}

class LoginViewModel(private val authRepository: AuthRepository) : ViewModel() {

    private val _uiState = MutableStateFlow<LoginUiState>(LoginUiState.Idle)
    val uiState: StateFlow<LoginUiState> = _uiState.asStateFlow()

    fun login(nombreUsuario: String, password: String) {
        if (nombreUsuario.isBlank() || password.isBlank()) {
            _uiState.value = LoginUiState.Error("Por favor ingrese usuario y contraseña")
            return
        }

        viewModelScope.launch {
            _uiState.value = LoginUiState.Loading
            when (val result = authRepository.login(nombreUsuario.trim(), password)) {
                is NetworkResult.Success -> {
                    _uiState.value = LoginUiState.Success
                }
                is NetworkResult.Error -> {
                    _uiState.value = LoginUiState.Error(result.message)
                }
                is NetworkResult.NetworkError -> {
                    _uiState.value = LoginUiState.Error("Error de red. Verifique su conexión al servidor.")
                }
                else -> {
                    _uiState.value = LoginUiState.Error("Error desconocido")
                }
            }
        }
    }

    fun loginDemo() {
        viewModelScope.launch {
            _uiState.value = LoginUiState.Loading
            when (val result = authRepository.loginDemo()) {
                is NetworkResult.Success -> _uiState.value = LoginUiState.Success
                is NetworkResult.Error -> _uiState.value = LoginUiState.Error(result.message)
                else -> _uiState.value = LoginUiState.Error("No se pudo iniciar modo demo")
            }
        }
    }
}
