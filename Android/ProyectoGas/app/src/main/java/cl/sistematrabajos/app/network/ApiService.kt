package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.model.CierreResponse
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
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
        @Query("vista") vista: String? = null,
        @Query("limit") limit: Int? = null,
        @Query("offset") offset: Int? = null
    ): Response<TrabajosResponse>

    @Multipart
    @POST("api/trabajos/{id}/cierre")
    suspend fun enviarCierre(
        @Path("id") trabajoId: Int,
        @Part foto: MultipartBody.Part,
        @Part("payload") payload: RequestBody
    ): Response<CierreResponse>
}
