package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.BuildConfig
import cl.sistematrabajos.app.data.local.LocalSession
import cl.sistematrabajos.app.data.local.TokenManager
import java.io.IOException
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

object RetrofitClient {

    private const val BASE_URL = "https://api-sistema-trabajos.onrender.com/"

    fun create(tokenManager: TokenManager, session: LocalSession? = null): ApiService {
        val authInterceptor = Interceptor { chain ->
            val request = chain.request()
            if (session == null) return@Interceptor chain.proceed(request)
            if (!runBlocking { tokenManager.isCurrent(session) }) {
                throw IOException("La sesión cambió antes de enviar la solicitud")
            }
            val authorized = request.newBuilder()
                .header("Authorization", "Bearer ${session.token}")
                .build()
            val response = chain.proceed(authorized)
            if (response.code == 401) runBlocking { tokenManager.clearSession(session) }
            response
        }

        val loggingInterceptor = HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BASIC
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }

        val client = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(loggingInterceptor)
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .build()

        return Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(ApiService::class.java)
    }
}
