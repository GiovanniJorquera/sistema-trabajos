package cl.sistematrabajos.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.runBlocking

private val Context.dataStore by preferencesDataStore(name = "user_session")

interface SessionStorage {
    val tokenFlow: Flow<String?>
    val usuarioNombreFlow: Flow<String?>
    val cuadrillaNombreFlow: Flow<String?>
    val trabajadorIdFlow: Flow<Int?>
    val cuadrillaIdFlow: Flow<Int?>

    suspend fun saveSession(
        token: String,
        usuarioNombre: String,
        cuadrillaNombre: String,
        trabajadorId: Int? = null,
        cuadrillaId: Int? = null
    )

    suspend fun clearSession()
}

class TokenManager(private val context: Context) : SessionStorage {

    companion object {
        private val TOKEN_KEY = stringPreferencesKey("jwt_token")
        private val USUARIO_NOMBRE_KEY = stringPreferencesKey("usuario_nombre")
        private val CUADRILLA_NOMBRE_KEY = stringPreferencesKey("cuadrilla_nombre")
        private val TRABAJADOR_ID_KEY = intPreferencesKey("trabajador_id")
        private val CUADRILLA_ID_KEY = intPreferencesKey("cuadrilla_id")
    }

    @Volatile
    private var cachedToken: String? = null

    override val tokenFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[TOKEN_KEY].also { cachedToken = it }
    }

    override val usuarioNombreFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[USUARIO_NOMBRE_KEY]
    }

    override val cuadrillaNombreFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[CUADRILLA_NOMBRE_KEY]
    }

    override val trabajadorIdFlow: Flow<Int?> = context.dataStore.data.map { preferences ->
        preferences[TRABAJADOR_ID_KEY]
    }

    override val cuadrillaIdFlow: Flow<Int?> = context.dataStore.data.map { preferences ->
        preferences[CUADRILLA_ID_KEY]
    }

    fun getCachedTokenSync(): String? {
        return cachedToken ?: runBlocking {
            context.dataStore.data.map { it[TOKEN_KEY] }.firstOrNull()
        }.also { cachedToken = it }
    }

    fun consumeTokenOnUnauthorized(failedToken: String?): Boolean {
        if (failedToken.isNullOrEmpty()) return false
        synchronized(this) {
            if (cachedToken != failedToken) return false
            cachedToken = null
            return true
        }
    }

    override suspend fun saveSession(
        token: String,
        usuarioNombre: String,
        cuadrillaNombre: String,
        trabajadorId: Int?,
        cuadrillaId: Int?
    ) {
        cachedToken = token
        context.dataStore.edit { preferences ->
            preferences[TOKEN_KEY] = token
            preferences[USUARIO_NOMBRE_KEY] = usuarioNombre
            preferences[CUADRILLA_NOMBRE_KEY] = cuadrillaNombre
            if (trabajadorId != null) {
                preferences[TRABAJADOR_ID_KEY] = trabajadorId
            } else {
                preferences.remove(TRABAJADOR_ID_KEY)
            }
            if (cuadrillaId != null) {
                preferences[CUADRILLA_ID_KEY] = cuadrillaId
            } else {
                preferences.remove(CUADRILLA_ID_KEY)
            }
        }
    }

    override suspend fun clearSession() {
        cachedToken = null
        context.dataStore.edit { preferences ->
            preferences.clear()
        }
    }
}
