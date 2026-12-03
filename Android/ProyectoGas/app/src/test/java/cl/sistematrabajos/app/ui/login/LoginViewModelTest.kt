package cl.sistematrabajos.app.ui.login

import cl.sistematrabajos.app.MainDispatcherRule
import cl.sistematrabajos.app.data.local.SessionStorage
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.model.UsuarioResponse
import cl.sistematrabajos.app.network.ApiService
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import retrofit2.Response
import java.io.IOException

@OptIn(ExperimentalCoroutinesApi::class)
class LoginViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeSessionStorage : SessionStorage {
        private val token = MutableStateFlow<String?>(null)
        override val tokenFlow: Flow<String?> = token
        override val usuarioNombreFlow: Flow<String?> = MutableStateFlow(null)
        override val cuadrillaNombreFlow: Flow<String?> = MutableStateFlow(null)
        override val trabajadorIdFlow: Flow<Int?> = MutableStateFlow(null)
        override val cuadrillaIdFlow: Flow<Int?> = MutableStateFlow(null)

        override suspend fun saveSession(
            token: String,
            usuarioNombre: String,
            cuadrillaNombre: String,
            trabajadorId: Int?,
            cuadrillaId: Int?,
            owner: String,
            rol: String
        ) {
            this.token.value = token
        }

        override suspend fun clearSession() {
            this.token.value = null
        }
    }

    private class FakeLoginApi(
        private val onLogin: suspend (LoginRequest) -> Response<LoginResponse>
    ) : ApiService {
        override suspend fun checkHealth(): Response<HealthResponse> =
            Response.success(HealthResponse("ok", null))

        override suspend fun login(request: LoginRequest): Response<LoginResponse> = onLogin(request)

        override suspend fun getTrabajos(
            tipo: String?,
            vista: String?,
            limit: Int?,
            offset: Int?
        ): Response<TrabajosResponse> = Response.success(TrabajosResponse(true, emptyList(), 0))

        override suspend fun enviarCierre(
            trabajoId: Int,
            foto: MultipartBody.Part,
            payload: RequestBody
        ): Response<CierreResponse> = Response.success(CierreResponse(true))
    }

    @Test
    fun `campos vacios muestran error de validacion sin llamar a la API`() = runTest {
        var called = false
        val api = FakeLoginApi {
            called = true
            Response.success(LoginResponse(true, null, "t", null))
        }
        val vm = LoginViewModel(AuthRepository(api, FakeSessionStorage()))

        vm.login("   ", "")

        assertTrue(vm.uiState.value is LoginUiState.Error)
        assertEquals(false, called)
    }

    @Test
    fun `login exitoso recorta espacios del usuario y pasa a estado Success`() = runTest {
        var sentUser = ""
        val api = FakeLoginApi { req ->
            sentUser = req.nombreUsuario
            Response.success(
                LoginResponse(
                    success = true,
                    message = "OK",
                    token = "jwt-123",
                    usuario = UsuarioResponse(1, "Juan", "TRABAJADOR", 10, 5, null)
                )
            )
        }
        val vm = LoginViewModel(AuthRepository(api, FakeSessionStorage()))

        vm.login("  jperez  ", "secret")

        assertEquals("jperez", sentUser)
        assertTrue(vm.uiState.value is LoginUiState.Success)
    }

    @Test
    fun `credenciales invalidas 401 pasan a estado Error`() = runTest {
        val api = FakeLoginApi {
            Response.error(401, "{\"success\":false}".toResponseBody("application/json".toMediaType()))
        }
        val vm = LoginViewModel(AuthRepository(api, FakeSessionStorage()))

        vm.login("jperez", "bad")

        val state = vm.uiState.value as LoginUiState.Error
        assertTrue(state.message.contains("Credenciales", ignoreCase = true))
    }

    @Test
    fun `falla de red muestra mensaje de conexion`() = runTest {
        val api = FakeLoginApi { throw IOException("timeout") }
        val vm = LoginViewModel(AuthRepository(api, FakeSessionStorage()))

        vm.login("jperez", "secret")

        val state = vm.uiState.value as LoginUiState.Error
        assertTrue(state.message.contains("red", ignoreCase = true))
    }

    @Test
    fun `loginDemo guarda token demo y pasa a estado Success`() = runTest {
        val storage = FakeSessionStorage()
        val api = FakeLoginApi { throw AssertionError("No debe llamar a la API de login") }
        val vm = LoginViewModel(AuthRepository(api, storage))

        vm.loginDemo()

        assertTrue(vm.uiState.value is LoginUiState.Success)
        assertEquals(AuthRepository.DEMO_OFFLINE_TOKEN, storage.tokenFlow.first())
    }
}
