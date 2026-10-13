package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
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
}
