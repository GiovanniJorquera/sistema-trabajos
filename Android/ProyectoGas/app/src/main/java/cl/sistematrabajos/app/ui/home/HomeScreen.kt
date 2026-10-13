package cl.sistematrabajos.app.ui.home

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: HomeViewModel,
    onNavigateToTrabajos: (tipo: String?) -> Unit,
    onLogout: () -> Unit
) {
    val usuarioNombre by viewModel.usuarioNombreFlow.collectAsState(initial = "Trabajador")
    val cuadrillaNombre by viewModel.cuadrillaNombreFlow.collectAsState(initial = "Cuadrilla")
    val trabajos by viewModel.trabajosPendientes.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    val cantidadPendientes = trabajos.size
    val cortesCount = trabajos.count { it.tipo.uppercase() == "CORTE" }
    val reposicionesCount = trabajos.count { it.tipo.uppercase() == "REPOSICION" || it.tipo.uppercase() == "REPOSICIÓN" }
    val fallidasCount = trabajos.count { it.estadoRespuesta?.uppercase() == "FALLIDA" }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Resumen de Trabajo") },
                actions = {
                    TextButton(onClick = { viewModel.logout(onLogout) }) {
                        Text("Cerrar Sesión")
                    }
                }
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            // Tarjeta de Bienvenida
            Card(
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(text = "¡Hola, ${usuarioNombre ?: "Trabajador"}!", style = MaterialTheme.typography.titleLarge)
                    Text(text = "Cuadrilla: ${cuadrillaNombre ?: "N/D"}", style = MaterialTheme.typography.bodyMedium)
                    Text(text = viewModel.fechaActual, style = MaterialTheme.typography.bodySmall)
                }
            }

            // Trabajos Pendientes
            Card(
                modifier = Modifier.fillMaxWidth(),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(20.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(text = "Trabajos Asignados", style = MaterialTheme.typography.titleMedium)
                        Text(text = "$cantidadPendientes pendientes", style = MaterialTheme.typography.headlineMedium)
                    }
                    Button(onClick = { viewModel.cargarResumen() }) {
                        Text(if (isLoading) "Actualizando..." else "Actualizar")
                    }
                }
            }

            if (errorMessage != null) {
                Text(text = errorMessage ?: "", color = MaterialTheme.colorScheme.error)
            }

            Text(text = "Accesos Rápidos", style = MaterialTheme.typography.titleMedium)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { onNavigateToTrabajos(null) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Todos ($cantidadPendientes)")
                }
                Button(
                    onClick = { onNavigateToTrabajos("CORTE") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Cortes ($cortesCount)")
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { onNavigateToTrabajos("REPOSICION") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Reposiciones ($reposicionesCount)")
                }
                Button(
                    onClick = { onNavigateToTrabajos(null) },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Fallidas ($fallidasCount)")
                }
            }
        }
    }
}
