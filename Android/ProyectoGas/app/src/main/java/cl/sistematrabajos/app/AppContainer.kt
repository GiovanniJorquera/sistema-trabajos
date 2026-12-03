package cl.sistematrabajos.app

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.LocalSession
import cl.sistematrabajos.app.data.local.RoomCierreQueueStore
import cl.sistematrabajos.app.data.local.RoomTrabajoCacheStore
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.location.FusedLocationProvider
import cl.sistematrabajos.app.location.LocationProvider
import cl.sistematrabajos.app.media.AndroidPhotoCompressor
import cl.sistematrabajos.app.media.PhotoCompressor
import cl.sistematrabajos.app.network.ApiService
import cl.sistematrabajos.app.network.ApiServiceDecoratorFactory
import cl.sistematrabajos.app.network.RetrofitClient
import cl.sistematrabajos.app.sync.SyncScheduler
import cl.sistematrabajos.app.sync.WorkManagerSyncScheduler
import cl.sistematrabajos.app.ui.detail.TrabajoDetailViewModel
import cl.sistematrabajos.app.ui.home.HomeViewModel
import cl.sistematrabajos.app.ui.login.LoginViewModel
import cl.sistematrabajos.app.ui.trabajos.TrabajosViewModel

class AppContainer(context: Context) {

    private val appContext = context.applicationContext

    val tokenManager by lazy { TokenManager(appContext) }
    val appDatabase by lazy { AppDatabase.getInstance(appContext) }
    private val loginApi by lazy { RetrofitClient.create(tokenManager) }
    private val authRepository by lazy { AuthRepository(loginApi, tokenManager) }
    private val locationProvider: LocationProvider by lazy { FusedLocationProvider(appContext) }
    private val photoCompressor: PhotoCompressor by lazy { AndroidPhotoCompressor(appContext) }

    private var apiVigente: Pair<String, ApiService>? = null

    @Synchronized
    fun apiFor(session: LocalSession): ApiService {
        apiVigente?.takeIf { it.first == session.generation }?.let { return it.second }
        val api = ApiServiceDecoratorFactory.wrap(RetrofitClient.create(tokenManager, session), session.token)
        apiVigente = session.generation to api
        return api
    }

    fun queueFor(session: LocalSession) = RoomCierreQueueStore(appDatabase.cierrePendienteDao(), session.owner)

    fun schedulerFor(session: LocalSession): SyncScheduler = WorkManagerSyncScheduler(appContext, session.generation)

    fun loginViewModelFactory(): ViewModelProvider.Factory = singleFactory { LoginViewModel(authRepository) }

    inner class SessionScope(session: LocalSession) {
        private val api = apiFor(session)
        private val auth = AuthRepository(api, tokenManager) { tokenManager.clearSession(session) }
        private val cache = RoomTrabajoCacheStore(appDatabase.trabajoDao(), session.cacheScope)
        private val trabajos = TrabajosRepository(api, cache) { tokenManager.isCurrent(session) }
        private val queue = queueFor(session)
        val scheduler = schedulerFor(session)

        fun homeViewModelFactory() = singleFactory { HomeViewModel(auth, trabajos, queue, scheduler) }

        fun trabajosViewModelFactory() = singleFactory { TrabajosViewModel(auth, trabajos, queue) }

        fun trabajoDetailViewModelFactory(trabajoId: Int) = singleFactory {
            TrabajoDetailViewModel(trabajos, trabajoId, locationProvider, photoCompressor, queue, scheduler)
        }
    }

    @Suppress("UNCHECKED_CAST")
    private fun <T : ViewModel> singleFactory(creator: () -> T): ViewModelProvider.Factory {
        return object : ViewModelProvider.Factory {
            override fun <VM : ViewModel> create(modelClass: Class<VM>): VM {
                return creator() as VM
            }
        }
    }
}
