package cl.sistematrabajos.app.navigation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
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
import cl.sistematrabajos.app.ui.detail.TrabajoDetailScreen
import cl.sistematrabajos.app.ui.detail.TrabajoDetailViewModel
import cl.sistematrabajos.app.ui.home.HomeScreen
import cl.sistematrabajos.app.ui.home.HomeViewModel
import cl.sistematrabajos.app.ui.login.LoginScreen
import cl.sistematrabajos.app.ui.login.LoginViewModel
import cl.sistematrabajos.app.ui.trabajos.TrabajosListScreen
import cl.sistematrabajos.app.ui.trabajos.TrabajosViewModel
import kotlinx.coroutines.flow.map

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
    val navController = rememberNavController()

    LaunchedEffect(appContainer, navController) {
        appContainer.unauthorizedEvents.collect {
            navController.navigate(Screen.Login.route) {
                popUpTo(0) { inclusive = true }
                launchSingleTop = true
            }
        }
    }

    val isAuthenticated by remember(appContainer) {
        appContainer.tokenManager.tokenFlow.map { !it.isNullOrEmpty() }
    }.collectAsState(initial = null)

    if (isAuthenticated == null) {
        Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
        }
        return
    }

    val startDestination = if (isAuthenticated == true) Screen.Home.route else Screen.Login.route

    NavHost(navController = navController, startDestination = startDestination) {
        composable(Screen.Login.route) {
            val viewModel: LoginViewModel = viewModel(
                factory = appContainer.loginViewModelFactory()
            )
            LoginScreen(
                viewModel = viewModel,
                onLoginSuccess = {
                    navController.navigate(Screen.Home.route) {
                        popUpTo(Screen.Login.route) { inclusive = true }
                        launchSingleTop = true
                    }
                }
            )
        }

        composable(Screen.Home.route) {
            val viewModel: HomeViewModel = viewModel(
                factory = appContainer.homeViewModelFactory()
            )
            HomeScreen(
                viewModel = viewModel,
                onNavigateToTrabajos = { tipo, vista ->
                    navController.navigate(Screen.TrabajosList.createRoute(tipo, vista))
                },
                onLogout = {
                    navController.navigate(Screen.Login.route) {
                        popUpTo(0) { inclusive = true }
                        launchSingleTop = true
                    }
                }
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
                factory = appContainer.trabajosViewModelFactory()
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
                factory = appContainer.trabajoDetailViewModelFactory(trabajoId)
            )
            TrabajoDetailScreen(
                viewModel = viewModel,
                onNavigateBack = { navController.popBackStack() }
            )
        }
    }
}
