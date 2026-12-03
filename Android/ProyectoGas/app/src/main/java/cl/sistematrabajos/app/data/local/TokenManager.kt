package cl.sistematrabajos.app.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.util.UUID

private val Context.dataStore by preferencesDataStore(name = "user_session")

class LocalSession(val owner: String, val generation: String, val token: String, val cacheScope: String)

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
        cuadrillaId: Int? = null,
        owner: String,
        rol: String
    )

    suspend fun clearSession()
}

class TokenManager(context: Context) : SessionStorage {
    private val dataStore = context.applicationContext.dataStore

    companion object {
        private val TOKEN = stringPreferencesKey("jwt_token")
        private val OWNER = stringPreferencesKey("account_owner")
        private val ROLE = stringPreferencesKey("session_role")
        private val GENERATION = stringPreferencesKey("session_generation")
        private val USER_NAME = stringPreferencesKey("usuario_nombre")
        private val CREW_NAME = stringPreferencesKey("cuadrilla_nombre")
        private val WORKER_ID = intPreferencesKey("trabajador_id")
        private val CREW_ID = intPreferencesKey("cuadrilla_id")
    }

    val sessionFlow: Flow<LocalSession?> = dataStore.data.map { preferences ->
        val owner = preferences[OWNER]
        val generation = preferences[GENERATION]
        val token = preferences[TOKEN]
        val rol = preferences[ROLE]
        if (owner != null && generation != null && token != null && rol != null) {
            val cacheScope = listOf(owner, rol, preferences[WORKER_ID], preferences[CREW_ID]).joinToString("|")
            LocalSession(owner, generation, token, cacheScope)
        } else null
    }

    override val tokenFlow = sessionFlow.map { it?.token }
    override val usuarioNombreFlow = dataStore.data.map { it[USER_NAME] }
    override val cuadrillaNombreFlow = dataStore.data.map { it[CREW_NAME] }
    override val trabajadorIdFlow = dataStore.data.map { it[WORKER_ID] }
    override val cuadrillaIdFlow = dataStore.data.map { it[CREW_ID] }

    suspend fun currentSession(): LocalSession? = sessionFlow.first()

    suspend fun isCurrent(session: LocalSession): Boolean =
        currentSession()?.generation == session.generation

    override suspend fun saveSession(
        token: String,
        usuarioNombre: String,
        cuadrillaNombre: String,
        trabajadorId: Int?,
        cuadrillaId: Int?,
        owner: String,
        rol: String
    ) {
        dataStore.edit { preferences ->
            preferences.clear()
            preferences[TOKEN] = token
            preferences[OWNER] = owner
            preferences[ROLE] = rol
            preferences[GENERATION] = UUID.randomUUID().toString()
            preferences[USER_NAME] = usuarioNombre
            preferences[CREW_NAME] = cuadrillaNombre
            trabajadorId?.let { preferences[WORKER_ID] = it }
            cuadrillaId?.let { preferences[CREW_ID] = it }
        }
    }

    override suspend fun clearSession() {
        dataStore.edit { it.clear() }
    }

    suspend fun clearSession(session: LocalSession) {
        dataStore.edit { preferences ->
            if (preferences[GENERATION] == session.generation) preferences.clear()
        }
    }
}
