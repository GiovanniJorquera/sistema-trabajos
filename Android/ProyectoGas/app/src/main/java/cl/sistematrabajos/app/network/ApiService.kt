package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.model.BatchSyncRequest
import cl.sistematrabajos.app.model.BatchSyncResponse
import cl.sistematrabajos.app.model.EvidenciaResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.MisAsignacionesResponse
import cl.sistematrabajos.app.model.MotivosFalloResponse
import cl.sistematrabajos.app.model.TrabajosResponse
import okhttp3.MultipartBody
import okhttp3.RequestBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Path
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

    // --- Endpoints Móviles Offline-First (ADR 0002 / Ticket 06) ---

    @GET("api/trabajos/mis-asignaciones")
    suspend fun getMisAsignaciones(
        @Query("fecha") fecha: String? = null
    ): Response<MisAsignacionesResponse>

    @POST("api/trabajos/sincronizar-batch")
    suspend fun sincronizarBatch(
        @Body request: BatchSyncRequest
    ): Response<BatchSyncResponse>

    @GET("api/catalogos/motivos-fallo")
    suspend fun getMotivosFallo(
        @Query("tipo") tipo: String? = null
    ): Response<MotivosFalloResponse>

    @Multipart
    @POST("api/trabajos/{id}/evidencias")
    suspend fun subirEvidencia(
        @Path("id") trabajoId: Int,
        @Part foto: MultipartBody.Part,
        @Part("tipo_evidencia") tipoEvidencia: RequestBody,
        @Part("latitud") latitud: RequestBody?,
        @Part("longitud") longitud: RequestBody?,
        @Part("timestamp") timestamp: RequestBody?
    ): Response<EvidenciaResponse>
}
