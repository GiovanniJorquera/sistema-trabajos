package cl.sistematrabajos.app.data.repository

import cl.sistematrabajos.app.data.local.SessionStorage
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.model.UsuarioResponse
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.NetworkResult
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import retrofit2.Response
import java.io.IOException

class AuthRepositoryTest {

    private class InMemorySessionStorage : SessionStorage {
        private val _token = MutableStateFlow<String?>(null)
        private val _usuario = MutableStateFlow<String?>(null)
        private val _cuadrilla = MutableStateFlow<String?>(null)
        private val _trabajadorId = MutableStateFlow<Int?>(null)
        private val _cuadrillaId = MutableStateFlow<Int?>(null)

        override val tokenFlow: Flow<String?> = _token
        override val usuarioNombreFlow: Flow<String?> = _usuario
        override val cuadrillaNombreFlow: Flow<String?> = _cuadrilla
        override val trabajadorIdFlow: Flow<Int?> = _trabajadorId
        override val cuadrillaIdFlow: Flow<Int?> = _cuadrillaId

        override suspend fun saveSession(
            token: String,
            usuarioNombre: String,
            cuadrillaNombre: String,
            trabajadorId: Int?,
            cuadrillaId: Int?,
            owner: String,
            rol: String
        ) {
            _token.value = token
            _usuario.value = usuarioNombre
            _cuadrilla.value = cuadrillaNombre
            _trabajadorId.value = trabajadorId
            _cuadrillaId.value = cuadrillaId
        }

        override suspend fun clearSession() {
            _token.value = null
            _usuario.value = null
            _cuadrilla.value = null
            _trabajadorId.value = null
            _cuadrillaId.value = null
        }
    }

    private class FakeApi(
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
    fun `login guarda sesion y usa respaldo Cuadrilla #id cuando backend omite nombre`() = runTest {
        val storage = InMemorySessionStorage()
        val api = FakeApi {
            Response.success(
                LoginResponse(
                    success = true,
                    message = "OK",
                    token = "jwt-abc",
                    usuario = UsuarioResponse(
                        id = 1,
                        nombre = "Carlos",
                        rol = "TRABAJADOR",
                        trabajadorId = 14,
                        cuadrillaId = 7,
                        nombreCuadrilla = null
                    )
                )
            )
        }
        val repo = AuthRepository(api, storage)

        val result = repo.login("carlos", "1234")

        assertEquals(NetworkResult.Success(true), result)
        assertEquals("jwt-abc", repo.tokenFlow.first())
        assertEquals("Carlos", repo.usuarioNombreFlow.first())
        assertEquals("Cuadrilla #7", repo.cuadrillaNombreFlow.first())
        assertEquals(14, repo.trabajadorIdFlow.first())
        assertEquals(7, repo.cuadrillaIdFlow.first())

        repo.logout()
        assertNull(repo.tokenFlow.first())
        assertNull(repo.cuadrillaIdFlow.first())
    }

    @Test
    fun `login retorna Error en 500 y NetworkError en IOException`() = runTest {
        val repo500 = AuthRepository(
            FakeApi { Response.error(500, "{}".toResponseBody("application/json".toMediaType())) },
            InMemorySessionStorage()
        )
        val res500 = repo500.login("a", "b")
        assertTrue(res500 is NetworkResult.Error && res500.code == 500)

        val repoNet = AuthRepository(
            FakeApi { throw IOException("no internet") },
            InMemorySessionStorage()
        )
        assertEquals(NetworkResult.NetworkError, repoNet.login("a", "b"))
    }

    @Test
    fun `loginDemo guarda sesion demo offline en compilacion debug`() = runTest {
        val storage = InMemorySessionStorage()
        val api = FakeApi { throw AssertionError("No debe llamar a la API de login") }
        val repo = AuthRepository(api, storage)

        val result = repo.loginDemo()

        assertEquals(NetworkResult.Success(true), result)
        assertEquals(AuthRepository.DEMO_OFFLINE_TOKEN, repo.tokenFlow.first())
        assertEquals("Juan Pérez (Demo)", repo.usuarioNombreFlow.first())
        assertEquals("Cuadrilla Norte", repo.cuadrillaNombreFlow.first())
        assertEquals(10, repo.trabajadorIdFlow.first())
        assertEquals(5, repo.cuadrillaIdFlow.first())
    }
}
