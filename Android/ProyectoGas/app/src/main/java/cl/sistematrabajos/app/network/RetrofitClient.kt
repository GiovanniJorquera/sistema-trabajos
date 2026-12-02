package cl.sistematrabajos.app.network

import android.os.Handler
import android.os.Looper
import cl.sistematrabajos.app.BuildConfig
import cl.sistematrabajos.app.data.local.TokenManager
import kotlinx.coroutines.runBlocking
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

object RetrofitClient {

    private const val BASE_URL = "https://api-sistema-trabajos.onrender.com/"

    fun create(tokenManager: TokenManager, onUnauthorized: () -> Unit): ApiService {
        val mainHandler = Handler(Looper.getMainLooper())

        val authInterceptor = Interceptor { chain ->
            val request = chain.request()
            val token = tokenManager.getCachedTokenSync()
            val requestBuilder = request.newBuilder()

            if (!token.isNullOrEmpty()) {
                requestBuilder.addHeader("Authorization", "Bearer $token")
            }

            val response = chain.proceed(requestBuilder.build())

            // Si el servidor responde 401 Unauthorized (excluyendo login), cerramos sesión una sola vez para ese token
            if (response.code == 401 && !request.url.encodedPath.contains("api/auth/login")) {
                if (tokenManager.consumeTokenOnUnauthorized(token)) {
                    runBlocking { tokenManager.clearSession() }
                    mainHandler.post { onUnauthorized() }
                }
            }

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
