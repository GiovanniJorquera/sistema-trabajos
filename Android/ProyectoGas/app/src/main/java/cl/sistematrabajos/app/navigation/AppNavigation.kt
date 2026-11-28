package cl.sistematrabajos.app.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalContext
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import cl.sistematrabajos.app.data.local.AppDatabase
import cl.sistematrabajos.app.data.local.RoomCierreQueueStore
import cl.sistematrabajos.app.data.local.TokenManager
import cl.sistematrabajos.app.data.repository.AuthRepository
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.location.FusedLocationProvider
import cl.sistematrabajos.app.media.AndroidPhotoCompressor
import cl.sistematrabajos.app.network.RetrofitClient
import cl.sistematrabajos.app.sync.WorkManagerSyncScheduler
import cl.sistematrabajos.app.ui.detail.TrabajoDetailScreen
import cl.sistematrabajos.app.ui.detail.TrabajoDetailViewModel
import cl.sistematrabajos.app.ui.home.HomeScreen
import cl.sistematrabajos.app.ui.home.HomeViewModel
import cl.sistematrabajos.app.ui.login.LoginScreen
import cl.sistematrabajos.app.ui.login.LoginViewModel
import cl.sistematrabajos.app.ui.trabajos.TrabajosListScreen
import cl.sistematrabajos.app.ui.trabajos.TrabajosViewModel

sealed class Screen(val route: String) {
    object Login : Screen("login")
    object Home : Screen("home")
    object TrabajosList : Screen("trabajos_list/{tipo}") {
        fun createRoute(tipo: String?) = "trabajos_list/${tipo ?: "ALL"}"
    }
    object TrabajoDetail : Screen("trabajo_detail/{trabajoId}") {
        fun createRoute(trabajoId: Int) = "trabajo_detail/$trabajoId"
    }
}

@Composable
fun AppNavigation() {
    val context = LocalContext.current
    val navController = rememberNavController()

    val tokenManager = TokenManager(context)
    val apiService = RetrofitClient.create(tokenManager) {
        // Callback al recibir 401 Unauthorized
        navController.navigate(Screen.Login.route) {
            popUpTo(0) { inclusive = true }
        }
    }

    val authRepository = AuthRepository(apiService, tokenManager)
    val trabajosRepository = TrabajosRepository(apiService)
    val appDatabase = AppDatabase.getInstance(context)
    val cierreQueueStore = RoomCierreQueueStore(appDatabase.cierrePendienteDao())
    val locationProvider = FusedLocationProvider(context)
    val photoCompressor = AndroidPhotoCompressor(context)
    val syncScheduler = WorkManagerSyncScheduler(context)

    val token by tokenManager.tokenFlow.collectAsState(initial = null)
    val startDestination = if (token.isNullOrEmpty()) Screen.Login.route else Screen.Home.route

    NavHost(navController = navController, startDestination = startDestination) {
        composable(Screen.Login.route) {
            val viewModel = LoginViewModel(authRepository)
            LoginScreen(
                viewModel = viewModel,
                onLoginSuccess = {
                    navController.navigate(Screen.Home.route) {
                        popUpTo(Screen.Login.route) { inclusive = true }
                    }
                }
            )
        }

        composable(Screen.Home.route) {
            val viewModel = HomeViewModel(authRepository, trabajosRepository)
            HomeScreen(
                viewModel = viewModel,
                onNavigateToTrabajos = { tipo ->
                    navController.navigate(Screen.TrabajosList.createRoute(tipo))
                },
                onLogout = {
                    navController.navigate(Screen.Login.route) {
                        popUpTo(0) { inclusive = true }
                    }
                }
            )
        }

        composable(
            route = Screen.TrabajosList.route,
            arguments = listOf(navArgument("tipo") { type = NavType.StringType; nullable = true })
        ) { backStackEntry ->
            val tipoParam = backStackEntry.arguments?.getString("tipo")
            val tipoInicial = if (tipoParam == "ALL") null else tipoParam

            val viewModel = TrabajosViewModel(authRepository, trabajosRepository, cierreQueueStore)
            TrabajosListScreen(
                viewModel = viewModel,
                tipoInicial = tipoInicial,
                onNavigateBack = { navController.popBackStack() },
                onNavigateToDetail = { trabajoId ->
                    navController.navigate(Screen.TrabajoDetail.createRoute(trabajoId))
                }
            )
        }

        composable(
            route = Screen.TrabajoDetail.route,
            arguments = listOf(navArgument("trabajoId") { type = NavType.IntType })
        ) { backStackEntry ->
            val trabajoId = backStackEntry.arguments?.getInt("trabajoId") ?: 0
            val viewModel = TrabajoDetailViewModel(
                trabajosRepository = trabajosRepository,
                trabajoId = trabajoId,
                locationProvider = locationProvider,
                photoCompressor = photoCompressor,
                cierreQueueStore = cierreQueueStore,
                syncScheduler = syncScheduler
            )
            TrabajoDetailScreen(
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }
    }
}
