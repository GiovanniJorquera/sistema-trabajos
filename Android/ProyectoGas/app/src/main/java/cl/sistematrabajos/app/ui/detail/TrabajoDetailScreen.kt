package cl.sistematrabajos.app.ui.detail

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrabajoDetailScreen(
    viewModel: TrabajoDetailViewModel,
    onNavigateBack: () -> Unit
) {
    val trabajo by viewModel.trabajo.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Detalle del Trabajo") },
                navigationIcon = {
                    TextButton(onClick = onNavigateBack) {
                        Text("Atrás")
                    }
                }
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(16.dp)
        ) {
            if (isLoading) {
                CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
            } else if (errorMessage != null) {
                Text(
                    text = errorMessage ?: "",
                    color = MaterialTheme.colorScheme.error,
                    modifier = Modifier.align(Alignment.Center)
                )
            } else if (trabajo != null) {
                val t = trabajo!!
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(text = "Aviso: ${t.aviso}", style = MaterialTheme.typography.titleLarge)
                            Text(text = "Tipo: ${t.tipo}", style = MaterialTheme.typography.titleMedium)
                            HorizontalDivider()
                            Text(text = "Cuenta Contrato: ${t.cuentaContrato}", style = MaterialTheme.typography.bodyLarge)
                            if (!t.direccion.isNullOrBlank()) {
                                Text(text = "Dirección: ${t.direccion}", style = MaterialTheme.typography.bodyMedium)
                            }
                            if (!t.localidad.isNullOrBlank()) {
                                Text(text = "Localidad: ${t.localidad}", style = MaterialTheme.typography.bodyMedium)
                            }
                            if (!t.medidor.isNullOrBlank()) {
                                Text(text = "Medidor: ${t.medidor}", style = MaterialTheme.typography.bodyMedium)
                            }
                            Text(text = "Fecha programada: ${t.fecha} ${t.hora ?: ""}", style = MaterialTheme.typography.bodyMedium)
                            Text(text = "Acción: ${t.accion ?: "N/D"}", style = MaterialTheme.typography.bodyMedium)
                            Text(text = "Cuadrilla: ${t.nombreCuadrilla ?: "N/D"}", style = MaterialTheme.typography.bodyMedium)
                            Text(text = "Estado en Plataforma: ${t.estadoPlataforma ?: "Pendiente"}", style = MaterialTheme.typography.bodyMedium)
                            Text(text = "Estado de Respuesta: ${t.estadoRespuesta ?: "N/D"}", style = MaterialTheme.typography.bodyMedium)
                            Text(text = "Resultado: ${t.resultado ?: "Sin registrar"}", style = MaterialTheme.typography.bodyMedium)
                        }
                    }

                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer)
                    ) {
                        Column(modifier = Modifier.padding(16.dp)) {
                            Text(
                                text = "Aviso importante: Esta versión es exclusivamente de consulta. El registro de resultados estará disponible en futuras actualizaciones.",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
        }
    }
}
