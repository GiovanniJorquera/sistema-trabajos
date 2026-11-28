package cl.sistematrabajos.app.ui.trabajos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.EmptyCierreQueueStore
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch

class TrabajosViewModel(
    private val authRepository: AuthRepository,
    private val trabajosRepository: TrabajosRepository,
    private val cierreQueueStore: CierreQueueStore = EmptyCierreQueueStore
) : ViewModel() {

    private val _rawTrabajos = MutableStateFlow<List<Trabajo>>(emptyList())

    private val _trabajos = MutableStateFlow<List<Trabajo>>(emptyList())
    val trabajos: StateFlow<List<Trabajo>> = _trabajos.asStateFlow()

    private val _miRutaTrabajos = MutableStateFlow<List<Trabajo>>(emptyList())
    val miRutaTrabajos: StateFlow<List<Trabajo>> = _miRutaTrabajos.asStateFlow()

    private val _apoyoCuadrillaTrabajos = MutableStateFlow<List<Trabajo>>(emptyList())
    val apoyoCuadrillaTrabajos: StateFlow<List<Trabajo>> = _apoyoCuadrillaTrabajos.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    init {
        viewModelScope.launch {
            combine(
                _rawTrabajos,
                cierreQueueStore.observePendingTrabajoIds(),
                authRepository.trabajadorIdFlow,
                authRepository.cuadrillaIdFlow
            ) { rawList, pendingIds, trabajadorId, cuadrillaId ->
                val pendingSet = pendingIds.toSet()
                val visibles = rawList.filterNot { it.id in pendingSet }
                val (miRuta, apoyo) = separarPorRuta(visibles, trabajadorId, cuadrillaId)
                Triple(visibles, miRuta, apoyo)
            }.collect { (visibles, miRuta, apoyo) ->
                _trabajos.value = visibles
                _miRutaTrabajos.value = miRuta
                _apoyoCuadrillaTrabajos.value = apoyo
            }
        }
    }

    fun cargarTrabajos(tipoFiltro: String? = null) {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.getTrabajos(tipo = tipoFiltro)) {
                is NetworkResult.Success -> {
                    _rawTrabajos.value = result.data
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

    companion object {
        /**
         * Separa los trabajos en "Mi Ruta" (asignados al trabajador actual, sin trabajador en su
         * cuadrilla, o marcados con es_mi_ruta = true) y "Apoyo a Cuadrilla" (compañeros de cuadrilla).
         */
        fun separarPorRuta(
            trabajos: List<Trabajo>,
            trabajadorIdActual: Int?,
            cuadrillaIdActual: Int?
        ): Pair<List<Trabajo>, List<Trabajo>> {
            val miRuta = mutableListOf<Trabajo>()
            val apoyo = mutableListOf<Trabajo>()
            for (trabajo in trabajos) {
                val esPropia = trabajo.esMiRuta ?: when {
                    trabajadorIdActual == null && cuadrillaIdActual == null -> true
                    trabajadorIdActual != null && trabajo.trabajadorId == trabajadorIdActual -> true
                    trabajo.trabajadorId == null && cuadrillaIdActual != null && trabajo.cuadrillaId == cuadrillaIdActual -> true
                    else -> false
                }
                if (esPropia) {
                    miRuta.add(trabajo)
                } else {
                    apoyo.add(trabajo)
                }
            }
            return miRuta to apoyo
        }
    }
}
