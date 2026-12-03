package cl.sistematrabajos.app.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import cl.sistematrabajos.app.SistemaTrabajosApp
import cl.sistematrabajos.app.AppContainer
import cl.sistematrabajos.app.data.local.LocalSession
import cl.sistematrabajos.app.ui.detail.TrabajoDetailScreen
import cl.sistematrabajos.app.ui.detail.TrabajoDetailViewModel
import cl.sistematrabajos.app.ui.home.HomeScreen
import cl.sistematrabajos.app.ui.home.HomeViewModel
import cl.sistematrabajos.app.ui.login.LoginScreen
import cl.sistematrabajos.app.ui.login.LoginViewModel
import cl.sistematrabajos.app.ui.trabajos.TrabajosListScreen
import cl.sistematrabajos.app.ui.trabajos.TrabajosViewModel
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.distinctUntilChangedBy

sealed class Screen(val route: String) {
    object Login : Screen("login")
    object Home : Screen("home")
    object TrabajosList : Screen("trabajos_list/{tipo}/{vista}") {
        fun createRoute(tipo: String? = null, vista: String? = "PENDIENTES") =
            "trabajos_list/${tipo ?: "ALL"}/${vista ?: "ALL"}"
    }
    object TrabajoDetail : Screen("trabajo_detail/{trabajoId}") {
        fun createRoute(trabajoId: Int) = "trabajo_detail/$trabajoId"
    }
}

@Composable
fun AppNavigation() {
    val context = LocalContext.current
    val appContainer = remember(context) {
        (context.applicationContext as SistemaTrabajosApp).container
    }
    val authState by remember(appContainer) {
        appContainer.tokenManager.sessionFlow
            .distinctUntilChangedBy { it?.generation }
            .map { AuthState(it) }
    }.collectAsState(initial = null)
    val state = authState
    if (state == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }
    key(state.session?.generation) {
        SessionNavigation(appContainer, state.session)
    }
}

private data class AuthState(val session: LocalSession?)

@Composable
private fun SessionNavigation(appContainer: AppContainer, session: LocalSession?) {
    val navController = rememberNavController()
    val scope = remember(session) { session?.let { appContainer.SessionScope(it) } }
    LaunchedEffect(scope) { scope?.scheduler?.scheduleSync() }
    val startDestination = if (scope != null) Screen.Home.route else Screen.Login.route

    NavHost(navController = navController, startDestination = startDestination) {
        composable(Screen.Login.route) {
            val viewModel: LoginViewModel = viewModel(
                factory = appContainer.loginViewModelFactory()
            )
            LoginScreen(
                viewModel = viewModel,
                onLoginSuccess = {}
            )
        }

        if (scope != null) {
            composable(Screen.Home.route) {
                val viewModel: HomeViewModel = viewModel(
                    factory = scope.homeViewModelFactory()
                )
                HomeScreen(
                    viewModel = viewModel,
                    onNavigateToTrabajos = { tipo, vista ->
                        navController.navigate(Screen.TrabajosList.createRoute(tipo, vista))
                    },
                    onLogout = {}
                )
            }

            composable(
                route = Screen.TrabajosList.route,
                arguments = listOf(
                    navArgument("tipo") { type = NavType.StringType; nullable = true },
                    navArgument("vista") { type = NavType.StringType; nullable = true }
                )
            ) { backStackEntry ->
                val tipoParam = backStackEntry.arguments?.getString("tipo")
                val vistaParam = backStackEntry.arguments?.getString("vista")
                val tipoInicial = if (tipoParam == "ALL") null else tipoParam
                val vistaInicial = if (vistaParam == "ALL") null else vistaParam

                val viewModel: TrabajosViewModel = viewModel(
                    factory = scope.trabajosViewModelFactory()
                )
                TrabajosListScreen(
                    viewModel = viewModel,
                    tipoInicial = tipoInicial,
                    vistaInicial = vistaInicial,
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
                val viewModel: TrabajoDetailViewModel = viewModel(
                    key = "trabajo_detail_$trabajoId",
                    factory = scope.trabajoDetailViewModelFactory(trabajoId)
                )
                TrabajoDetailScreen(
                    viewModel = viewModel,
                    onNavigateBack = { navController.popBackStack() }
                )
            }
        }
    }
}
