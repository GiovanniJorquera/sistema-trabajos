package cl.sistematrabajos.app

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.CierreQueueStore
import cl.sistematrabajos.app.data.local.RoomCierreQueueStore
import cl.sistematrabajos.app.data.local.RoomTrabajoCacheStore
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.data.local.TrabajoCacheStore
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
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow

class AppContainer(context: Context) {

    private val appContext = context.applicationContext

    private val _unauthorizedEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val unauthorizedEvents: SharedFlow<Unit> = _unauthorizedEvents.asSharedFlow()

    val tokenManager: TokenManager by lazy { TokenManager(appContext) }

    val apiService: ApiService by lazy {
        val realApi = RetrofitClient.create(tokenManager) {
            _unauthorizedEvents.tryEmit(Unit)
        }
        ApiServiceDecoratorFactory.wrap(realApi, tokenManager)
    }

    val appDatabase: AppDatabase by lazy { AppDatabase.getInstance(appContext) }
    val trabajoCacheStore: TrabajoCacheStore by lazy {
        RoomTrabajoCacheStore(appDatabase.trabajoDao())
    }
    val cierreQueueStore: CierreQueueStore by lazy {
        RoomCierreQueueStore(appDatabase.cierrePendienteDao())
    }

    val authRepository: AuthRepository by lazy { AuthRepository(apiService, tokenManager) }
    val trabajosRepository: TrabajosRepository by lazy {
        TrabajosRepository(apiService, trabajoCacheStore)
    }

    val locationProvider: LocationProvider by lazy { FusedLocationProvider(appContext) }
    val photoCompressor: PhotoCompressor by lazy { AndroidPhotoCompressor(appContext) }
    val syncScheduler: SyncScheduler by lazy { WorkManagerSyncScheduler(appContext) }

    fun loginViewModelFactory(): ViewModelProvider.Factory = singleFactory {
        LoginViewModel(authRepository)
    }

    fun homeViewModelFactory(): ViewModelProvider.Factory = singleFactory {
        HomeViewModel(authRepository, trabajosRepository, cierreQueueStore)
    }

    fun trabajosViewModelFactory(): ViewModelProvider.Factory = singleFactory {
        TrabajosViewModel(authRepository, trabajosRepository, cierreQueueStore)
    }

    fun trabajoDetailViewModelFactory(trabajoId: Int): ViewModelProvider.Factory = singleFactory {
        TrabajoDetailViewModel(
            trabajosRepository = trabajosRepository,
            trabajoId = trabajoId,
            locationProvider = locationProvider,
            photoCompressor = photoCompressor,
            cierreQueueStore = cierreQueueStore,
            syncScheduler = syncScheduler
        )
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
