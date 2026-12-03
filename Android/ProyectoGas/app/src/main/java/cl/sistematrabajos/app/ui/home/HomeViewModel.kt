package cl.sistematrabajos.app.ui.home

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cl.sistematrabajos.app.data.local.CierrePendienteEntity
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.EmptyCierreQueueStore
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.network.NetworkResult
import cl.sistematrabajos.app.sync.NoOpSyncScheduler
import cl.sistematrabajos.app.sync.SyncScheduler
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class HomeViewModel(
    private val authRepository: AuthRepository,
    private val trabajosRepository: TrabajosRepository,
    private val cierreQueueStore: CierreQueueStore = EmptyCierreQueueStore,
    syncScheduler: SyncScheduler = NoOpSyncScheduler
) : ViewModel() {

    data class EstadoSync(val pendientes: Int = 0, val reintentos: Int = 0,
        val intervenciones: Int = 0, val sincronizados: Int = 0, val activo: Boolean = false)

    val estadoSync = combine(
        cierreQueueStore.observePendingCierres(), cierreQueueStore.observeSyncedCount(), syncScheduler.observeActive()
    ) { pendientes, sincronizados, activo ->
        EstadoSync(
            pendientes.count { it.syncIssue == null },
            pendientes.count { it.syncIssue == "RETRY" },
            pendientes.count { it.syncIssue == "INTERVENTION" },
            sincronizados,
            activo
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), EstadoSync())

    val usuarioNombreFlow = authRepository.usuarioNombreFlow

    private val _rawTrabajos = MutableStateFlow<List<Trabajo>>(emptyList())

    private val _trabajosPendientes = MutableStateFlow<List<Trabajo>>(emptyList())
    val trabajosPendientes: StateFlow<List<Trabajo>> = _trabajosPendientes.asStateFlow()

    private val _realizadosCount = MutableStateFlow(0)
    val realizadosCount: StateFlow<Int> = _realizadosCount.asStateFlow()

    private val _fallidasCount = MutableStateFlow(0)
    val fallidasCount: StateFlow<Int> = _fallidasCount.asStateFlow()

    private val _cierresPendientesSyncCount = MutableStateFlow(0)
    val cierresPendientesSyncCount: StateFlow<Int> = _cierresPendientesSyncCount.asStateFlow()

    private val _cuadrillaNombre = MutableStateFlow("Cuadrilla")
    val cuadrillaNombre: StateFlow<String> = _cuadrillaNombre.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _errorMessage = MutableStateFlow<String?>(null)
    val errorMessage: StateFlow<String?> = _errorMessage.asStateFlow()

    val fechaActual: String
        get() {
            val sdf = SimpleDateFormat("EEEE, dd 'de' MMMM 'de' yyyy", Locale.forLanguageTag("es-CL"))
            return sdf.format(Date())
        }

    private data class HomeInputs(
        val rawList: List<Trabajo>,
        val pendingIds: Set<Int>,
        val pendingCierres: List<CierrePendienteEntity>
    )

    init {
        viewModelScope.launch {
            val inputsFlow = combine(
                _rawTrabajos,
                cierreQueueStore.observePendingTrabajoIds(),
                cierreQueueStore.observePendingCierres()
            ) { rawList, pendingIds, pendingCierres ->
                HomeInputs(
                    rawList = rawList,
                    pendingIds = pendingIds.toSet(),
                    pendingCierres = pendingCierres
                )
            }

            combine(
                inputsFlow,
                authRepository.cuadrillaNombreFlow,
                authRepository.cuadrillaIdFlow
            ) { inputs, storedCuadrillaName, cuadrillaId ->
                val pendingCierreMap = inputs.pendingCierres.associateBy { it.trabajoId }
                val actualizados = inputs.rawList.map { t ->
                    val cierreLocal = pendingCierreMap[t.id]
                    if (cierreLocal != null) {
                        t.copy(accion = cierreLocal.accion, resultado = cierreLocal.resultado)
                    } else {
                        t
                    }
                }
                val pendientes = actualizados.filter {
                    it.id !in inputs.pendingIds && esTrabajoPendiente(it)
                }
                val realizados = actualizados.count {
                    it.resultado?.trim()?.uppercase() == "COMPLETADO"
                }
                val fallidas = actualizados.count {
                    it.resultado?.trim()?.uppercase() == "FALLIDO"
                }

                val cuadrillaReal = inputs.rawList
                    .firstOrNull { it.cuadrillaId == cuadrillaId && !it.nombreCuadrilla.isNullOrBlank() }
                    ?.nombreCuadrilla
                    ?: storedCuadrillaName?.takeIf { it.isNotBlank() && !it.startsWith("Cuadrilla #") }
                    ?: storedCuadrillaName
                    ?: "Sin cuadrilla"

                QuadState(
                    pendientes = pendientes,
                    realizadosCount = realizados,
                    fallidasCount = fallidas,
                    syncQueueCount = inputs.pendingIds.size,
                    cuadrillaNombre = cuadrillaReal
                )
            }.collect { state ->
                _trabajosPendientes.value = state.pendientes
                _realizadosCount.value = state.realizadosCount
                _fallidasCount.value = state.fallidasCount
                _cierresPendientesSyncCount.value = state.syncQueueCount
                _cuadrillaNombre.value = state.cuadrillaNombre
            }
        }
        cargarResumen()
    }

    fun cargarResumen() {
        viewModelScope.launch {
            _isLoading.value = true
            _errorMessage.value = null
            when (val result = trabajosRepository.getTrabajos(limit = 1000)) {
                is NetworkResult.Success -> {
                    _rawTrabajos.value = result.data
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

    private data class QuadState(
        val pendientes: List<Trabajo>,
        val realizadosCount: Int,
        val fallidasCount: Int,
        val syncQueueCount: Int,
        val cuadrillaNombre: String
    )

    companion object {
        fun esTrabajoPendiente(trabajo: Trabajo): Boolean {
            val res = trabajo.resultado?.trim()?.uppercase()
            return res.isNullOrEmpty() || res == "PENDIENTE" || res == "POR_REVISAR"
        }
    }
}
