package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.AsignacionesResponse
import cl.sistematrabajos.app.model.MotivosFalloResponse
import cl.sistematrabajos.app.model.SyncBatchRequest
import cl.sistematrabajos.app.model.SyncBatchResponse
import cl.sistematrabajos.app.model.TrabajosResponse
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.POST
import retrofit2.http.Query

interface ApiService {

    @GET("api/health")
    suspend fun checkHealth(): Response<HealthResponse>

    @POST("api/auth/login")
    suspend fun login(
        @Body request: LoginRequest
    ): Response<LoginResponse>

    @GET("api/trabajos")
    suspend fun getTrabajos(
        @Query("tipo") tipo: String? = null,
        @Query("estado") estado: String? = null
    ): Response<TrabajosResponse>

    @GET("api/trabajos/motivos-fallo")
    suspend fun getMotivosFallo(
        @Query("ambito") ambito: String? = null
    ): Response<MotivosFalloResponse>

    @GET("api/trabajos/mis-asignaciones")
    suspend fun getMisAsignaciones(
        @Query("incluir_ejecutados") incluirEjecutados: Boolean? = null
    ): Response<AsignacionesResponse>

    @POST("api/trabajos/sincronizar-batch")
    suspend fun sincronizarBatch(
        @Body request: SyncBatchRequest
    ): Response<SyncBatchResponse>
}
