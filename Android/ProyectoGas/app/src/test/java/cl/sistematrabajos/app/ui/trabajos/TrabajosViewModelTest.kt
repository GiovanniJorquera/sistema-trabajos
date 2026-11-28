package cl.sistematrabajos.app.ui.trabajos

import cl.sistematrabajos.app.MainDispatcherRule
import cl.sistematrabajos.app.data.local.SessionStorage
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class TrabajosViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeSessionStorage(
        trabajadorId: Int? = 10,
        cuadrillaId: Int? = 5
    ) : SessionStorage {
        private val _token = MutableStateFlow<String?>("fake-jwt")
        private val _usuarioNombre = MutableStateFlow<String?>("Juan Pérez")
        private val _cuadrillaNombre = MutableStateFlow<String?>("Cuadrilla Norte")
        private val _trabajadorId = MutableStateFlow(trabajadorId)
        private val _cuadrillaId = MutableStateFlow(cuadrillaId)

        override val tokenFlow: Flow<String?> = _token
        override val usuarioNombreFlow: Flow<String?> = _usuarioNombre
        override val cuadrillaNombreFlow: Flow<String?> = _cuadrillaNombre
        override val trabajadorIdFlow: Flow<Int?> = _trabajadorId
        override val cuadrillaIdFlow: Flow<Int?> = _cuadrillaId

        override suspend fun saveSession(
            token: String,
            usuarioNombre: String,
            cuadrillaNombre: String,
            trabajadorId: Int?,
            cuadrillaId: Int?
        ) {
            _token.value = token
            _usuarioNombre.value = usuarioNombre
            _cuadrillaNombre.value = cuadrillaNombre
            _trabajadorId.value = trabajadorId
            _cuadrillaId.value = cuadrillaId
        }

        override suspend fun clearSession() {
            _token.value = null
            _usuarioNombre.value = null
            _cuadrillaNombre.value = null
            _trabajadorId.value = null
            _cuadrillaId.value = null
        }
    }

    private class FakeApiService(private val trabajos: List<Trabajo>) : ApiService {
        override suspend fun checkHealth(): Response<HealthResponse> =
            Response.success(HealthResponse("ok", null))

        override suspend fun login(request: LoginRequest): Response<LoginResponse> =
            Response.success(LoginResponse(false, null, null, null))

        override suspend fun getTrabajos(tipo: String?, estado: String?): Response<TrabajosResponse> {
            val filtered = if (tipo.isNullOrBlank()) trabajos else trabajos.filter { it.tipo == tipo }
            return Response.success(TrabajosResponse(success = true, data = filtered, total = filtered.size))
        }
    }

    private fun crearTrabajo(
        id: Int,
        aviso: String,
        trabajadorId: Int? = null,
        cuadrillaId: Int? = 5,
        esMiRuta: Boolean? = null,
        trabajadorNombre: String? = null
    ) = Trabajo(
        id = id,
        cuentaContrato = "9000$id",
        aviso = aviso,
        fecha = "2026-11-28",
        hora = "09:00",
        tipo = "LECTURA",
        accion = null,
        cuadrillaId = cuadrillaId,
        nombreCuadrilla = "Cuadrilla Norte",
        estadoPlataforma = "ASIGNADO",
        estadoRespuesta = null,
        resultado = "PENDIENTE",
        direccion = "Av. Principal $id",
        localidad = "Concepción",
        medidor = "M-$id",
        trabajadorId = trabajadorId,
        trabajadorNombre = trabajadorNombre,
        esMiRuta = esMiRuta
    )

    @Test
    fun `separa trabajos usando es_mi_ruta del backend en Mi Ruta y Apoyo a Cuadrilla`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, esMiRuta = true),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = null, esMiRuta = true),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 22, esMiRuta = false, trabajadorNombre = "Pedro")
        )
        val api = FakeApiService(lista)
        val session = FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api))

        viewModel.cargarTrabajos()

        assertEquals(listOf(1, 2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(listOf(3), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })
    }

    @Test
    fun `separa trabajos por trabajadorId y cuadrillaId cuando es_mi_ruta viene nulo`() = runTest {
        val lista = listOf(
            crearTrabajo(id = 1, aviso = "AV-01", trabajadorId = 10, cuadrillaId = 5, esMiRuta = null),
            crearTrabajo(id = 2, aviso = "AV-02", trabajadorId = null, cuadrillaId = 5, esMiRuta = null),
            crearTrabajo(id = 3, aviso = "AV-03", trabajadorId = 99, cuadrillaId = 5, esMiRuta = null)
        )
        val api = FakeApiService(lista)
        val session = FakeSessionStorage(trabajadorId = 10, cuadrillaId = 5)
        val viewModel = TrabajosViewModel(AuthRepository(api, session), TrabajosRepository(api))

        viewModel.cargarTrabajos()

        assertEquals(listOf(1, 2), viewModel.miRutaTrabajos.value.map { it.id })
        assertEquals(listOf(3), viewModel.apoyoCuadrillaTrabajos.value.map { it.id })
    }
}
