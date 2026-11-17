package cl.sistematrabajos.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "user_session")

class TokenManager(private val context: Context) {

    companion object {
        private val TOKEN_KEY = stringPreferencesKey("jwt_token")
        private val USUARIO_ID_KEY = intPreferencesKey("usuario_id")
        private val USUARIO_NOMBRE_KEY = stringPreferencesKey("usuario_nombre")
        private val CUADRILLA_NOMBRE_KEY = stringPreferencesKey("cuadrilla_nombre")
    }

    val tokenFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[TOKEN_KEY]
    }

    val usuarioNombreFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[USUARIO_NOMBRE_KEY]
    }

    val usuarioIdFlow: Flow<Int?> = context.dataStore.data.map { preferences ->
        preferences[USUARIO_ID_KEY]
    }

    val cuadrillaNombreFlow: Flow<String?> = context.dataStore.data.map { preferences ->
        preferences[CUADRILLA_NOMBRE_KEY]
    }

    suspend fun saveSession(
        token: String,
        usuarioId: Int,
        usuarioNombre: String,
        cuadrillaNombre: String
    ) {
        context.dataStore.edit { preferences ->
            preferences[TOKEN_KEY] = token
            preferences[USUARIO_ID_KEY] = usuarioId
            preferences[USUARIO_NOMBRE_KEY] = usuarioNombre
            preferences[CUADRILLA_NOMBRE_KEY] = cuadrillaNombre
        }
    }

    suspend fun clearSession() {
        context.dataStore.edit { preferences ->
            preferences.clear()
        }
    }
}
