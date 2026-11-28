package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.data.local.RoomTrabajoCacheStore
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.ConteosTrabajos
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import com.google.gson.Gson
import com.google.gson.JsonObject
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okio.Buffer
import retrofit2.Response

object ApiServiceDecoratorFactory {
    fun wrap(realApi: ApiService, tokenManager: TokenManager): ApiService {
        return DemoAwareApiService(realApi, tokenManager)
    }
}

private class DemoAwareApiService(
    private val realApi: ApiService,
    private val tokenManager: TokenManager
) : ApiService {

    private val lock = Any()
    private val demoTrabajos = mutableListOf(
        Trabajo(
            id = 101,
            cuentaContrato = "90045120",
            aviso = "409182",
            fecha = "2026-11-28",
            hora = "09:30",
            tipo = "LECTURA",
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "EN RUTA",
            estadoRespuesta = null,
            resultado = "PENDIENTE",
            direccion = "Av. Los Carrera 450",
            localidad = "Concepción",
            medidor = "M-778899",
            trabajadorId = 10,
            trabajadorNombre = "Juan Pérez",
            esMiRuta = true
        ),
        Trabajo(
            id = 102,
            cuentaContrato = "90045199",
            aviso = "409205",
            fecha = "2026-11-28",
            hora = "10:15",
            tipo = "LECTURA",
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "ASIGNADO",
            estadoRespuesta = null,
            resultado = "PENDIENTE",
            direccion = "O'Higgins 1120",
            localidad = "Concepción",
            medidor = null,
            trabajadorId = 10,
            trabajadorNombre = "Juan Pérez",
            esMiRuta = true
        ),
        Trabajo(
            id = 103,
            cuentaContrato = "90045234",
            aviso = "510340",
            fecha = "2026-11-28",
            hora = "11:00",
            tipo = "CORTE",
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "EN RUTA",
            estadoRespuesta = null,
            resultado = "PENDIENTE",
            direccion = "San Martín 890",
            localidad = "Concepción",
            medidor = "M-334455",
            trabajadorId = 10,
            trabajadorNombre = "Juan Pérez",
            esMiRuta = true
        ),
        Trabajo(
            id = 104,
            cuentaContrato = "90045310",
            aviso = "612008",
            fecha = "2026-11-28",
            hora = "12:00",
            tipo = "REPOSICION",
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "ASIGNADO",
            estadoRespuesta = null,
            resultado = "PENDIENTE",
            direccion = "Paicaví 2340",
            localidad = "Concepción",
            medidor = "M-661122",
            trabajadorId = null,
            trabajadorNombre = null,
            esMiRuta = true
        ),
        Trabajo(
            id = 105,
            cuentaContrato = "90045401",
            aviso = "409510",
            fecha = "2026-11-28",
            hora = "14:00",
            tipo = "LECTURA",
            accion = null,
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "EN RUTA",
            estadoRespuesta = null,
            resultado = "PENDIENTE",
            direccion = "Aníbal Pinto 512",
            localidad = "Concepción",
            medidor = "M-990011",
            trabajadorId = 22,
            trabajadorNombre = "Pedro González",
            esMiRuta = false
        ),
        Trabajo(
            id = 106,
            cuentaContrato = "90045588",
            aviso = "510999",
            fecha = "2026-11-28",
            hora = "15:10",
            tipo = "CORTE",
            accion = "CASA CERRADA",
            cuadrillaId = 5,
            nombreCuadrilla = "Cuadrilla Norte",
            estadoPlataforma = "EN RUTA",
            estadoRespuesta = null,
            resultado = "FALLIDO",
            direccion = "Barros Arana 780",
            localidad = "Concepción",
            medidor = "M-112233",
            trabajadorId = 10,
            trabajadorNombre = "Juan Pérez",
            esMiRuta = true
        )
    )

    private fun isDemoSession(): Boolean =
        tokenManager.getCachedTokenSync() == AuthRepository.DEMO_OFFLINE_TOKEN

    override suspend fun checkHealth(): Response<HealthResponse> = realApi.checkHealth()

    override suspend fun login(request: LoginRequest): Response<LoginResponse> =
        realApi.login(request)

    override suspend fun getTrabajos(
        tipo: String?,
        vista: String?,
        limit: Int?,
        offset: Int?
    ): Response<TrabajosResponse> {
        if (!isDemoSession()) {
            return realApi.getTrabajos(tipo = tipo, vista = vista, limit = limit, offset = offset)
        }
        val snapshot = synchronized(lock) { demoTrabajos.toList() }
        val filtrados = RoomTrabajoCacheStore.filterTrabajos(snapshot, tipo, vista)
        val conteos = ConteosTrabajos(
            pendientes = snapshot.count { it.resultado == "PENDIENTE" || it.resultado == "POR_REVISAR" },
            corte = snapshot.count { it.tipo == "CORTE" && it.resultado == "COMPLETADO" },
            reposicion = snapshot.count { it.tipo == "REPOSICION" && it.resultado == "COMPLETADO" },
            fallidas = snapshot.count { it.resultado == "FALLIDO" }
        )
        return Response.success(
            TrabajosResponse(
                success = true,
                data = filtrados,
                total = filtrados.size,
                conteos = conteos
            )
        )
    }

    override suspend fun enviarCierre(
        trabajoId: Int,
        foto: MultipartBody.Part,
        payload: RequestBody
    ): Response<CierreResponse> {
        if (!isDemoSession()) {
            return realApi.enviarCierre(trabajoId, foto, payload)
        }
        val buffer = Buffer()
        payload.writeTo(buffer)
        val json = Gson().fromJson(buffer.readUtf8(), JsonObject::class.java)
        val accion = json.get("accion")?.takeIf { !it.isJsonNull }?.asString
        val resultado = json.get("resultado")?.takeIf { !it.isJsonNull }?.asString ?: "COMPLETADO"

        synchronized(lock) {
            val idx = demoTrabajos.indexOfFirst { it.id == trabajoId }
            if (idx >= 0) {
                demoTrabajos[idx] = demoTrabajos[idx].copy(
                    accion = accion,
                    resultado = resultado
                )
            }
        }
        return Response.success(
            CierreResponse(
                success = true,
                idempotente = false,
                trabajoId = trabajoId,
                lecturaOcrId = trabajoId * 10,
                fotoUrl = "demo://local/$trabajoId.jpg",
                message = "Cierre simulado en modo demo offline"
            )
        )
    }
}
