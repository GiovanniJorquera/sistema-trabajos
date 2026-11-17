package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.data.local.TokenManager
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

object RetrofitClient {

    // 10.0.2.2 es la IP para acceder a localhost del computador desde el emulador Android
    private const val BASE_URL = "https://api-sistema-trabajos.onrender.com/"

    fun create(tokenManager: TokenManager, onUnauthorized: () -> Unit): ApiService {
        
        val authInterceptor = Interceptor { chain ->
            val request = chain.request()
            val token = runBlocking { tokenManager.tokenFlow.firstOrNull() }
            val requestBuilder = request.newBuilder()

            if (!token.isNull_or_empty()) {
                requestBuilder.addHeader("Authorization", "Bearer $token")
            }

            val response = chain.proceed(requestBuilder.build())

            // Si el servidor responde 401 Unauthorized, cerramos sesión (excluyendo login) y ejecutamos en el hilo principal
            if (response.code == 401 && !request.url.encodedPath.contains("api/auth/login")) {
                runBlocking { tokenManager.clearSession() }
                android.os.Handler(android.os.Looper.getMainLooper()).post {
                    onUnauthorized()
                }
            }

            response
        }

        val loggingInterceptor = HttpLoggingInterceptor().apply {
            redactHeader("Authorization")
            level = HttpLoggingInterceptor.Level.BODY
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
            .addConverterFactory(GsonConverterFactory.create(ApiGson.create()))
            .build()
            .create(ApiService::class.java)
    }
}

private fun String?.isNull_or_empty(): Boolean = this.isNullOrEmpty()
