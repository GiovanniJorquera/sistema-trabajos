package cl.sistematrabajos.app.ui.trabajos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.EmptyCierreQueueStore
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import cl.sistematrabajos.app.ui.home.HomeViewModel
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
    private val _vistaActual = MutableStateFlow<String?>(null)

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

    private data class FilterInputs(
        val rawList: List<Trabajo>,
        val pendingIds: Set<Int>,
        val pendingCierres: Map<Int, CierrePendienteEntity>,
        val vista: String?
    )

    init {
        viewModelScope.launch {
            val cierresInputsFlow = combine(
                _rawTrabajos,
                cierreQueueStore.observePendingTrabajoIds(),
                cierreQueueStore.observePendingCierres(),
                _vistaActual
            ) { rawList, pendingIds, pendingCierres, vista ->
                FilterInputs(
                    rawList = rawList,
                    pendingIds = pendingIds.toSet(),
                    pendingCierres = pendingCierres.associateBy { it.trabajoId },
                    vista = vista
                )
            }

            combine(
                cierresInputsFlow,
                authRepository.trabajadorIdFlow,
                authRepository.cuadrillaIdFlow
            ) { inputs, trabajadorId, cuadrillaId ->
                val actualizados = inputs.rawList.map { trabajo ->
                    val cierreLocal = inputs.pendingCierres[trabajo.id]
                    if (cierreLocal != null) {
                        trabajo.copy(
                            accion = cierreLocal.accion,
                            resultado = cierreLocal.resultado
                        )
                    } else {
                        trabajo
                    }
                }

                val visibles = when (inputs.vista?.trim()?.uppercase()) {
                    "REALIZADOS" -> actualizados.filter {
                        it.resultado?.trim()?.uppercase() == "COMPLETADO"
                    }
                    "FALLIDAS" -> actualizados.filter {
                        it.resultado?.trim()?.uppercase() == "FALLIDO"
                    }
                    "TODOS" -> actualizados
                    "PENDIENTES" -> actualizados.filter {
                        it.id !in inputs.pendingIds && HomeViewModel.esTrabajoPendiente(it)
                    }
                    else -> actualizados.filterNot { it.id in inputs.pendingIds }
                }

                val (miRuta, apoyo) = separarPorRuta(visibles, trabajadorId, cuadrillaId)
                Triple(visibles, miRuta, apoyo)
            }.collect { (visibles, miRuta, apoyo) ->
                _trabajos.value = visibles
                _miRutaTrabajos.value = miRuta
                _apoyoCuadrillaTrabajos.value = apoyo
            }
        }
    }

    fun cargarTrabajos(tipoFiltro: String? = null, vistaFiltro: String? = null) {
        viewModelScope.launch {
            _vistaActual.value = vistaFiltro
            _isLoading.value = true
            _errorMessage.value = null
            val apiVista = when (vistaFiltro?.trim()?.uppercase()) {
                "REALIZADOS", "TODOS" -> null
                else -> vistaFiltro
            }
            when (val result = trabajosRepository.getTrabajos(tipo = tipoFiltro, vista = apiVista)) {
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
