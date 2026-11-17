package cl.sistematrabajos.app.ui.trabajos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.util.NavigationHelper

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrabajosListScreen(
    viewModel: TrabajosViewModel,
    tipoInicial: String? = null,
    onNavigateBack: () -> Unit,
    onNavigateToDetail: (trabajoId: Int) -> Unit
) {
    val trabajos by viewModel.trabajos.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    var searchQuery by remember { mutableStateOf("") }
    var selectedFilter by remember { mutableStateOf(tipoInicial) }

    LaunchedEffect(selectedFilter) {
        viewModel.cargarTrabajos(tipoFiltro = selectedFilter)
    }

    val trabajosFiltrados = trabajos.filter { trabajo ->
        val matchesSearch = searchQuery.isBlank() ||
                trabajo.aviso.contains(searchQuery, ignoreCase = true) ||
                trabajo.cuentaContrato.contains(searchQuery, ignoreCase = true)
        matchesSearch
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Mis Trabajos") },
                navigationIcon = {
                    TextButton(onClick = onNavigateBack) {
                        Text("Atrás")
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
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // Buscador
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                label = { Text("Buscar por Aviso o Cuenta Contrato") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true
            )

            // Filtros de Tipo
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = selectedFilter == null,
                    onClick = { selectedFilter = null },
                    label = { Text("Todos") }
                )
                FilterChip(
                    selected = selectedFilter == "CORTE",
                    onClick = { selectedFilter = "CORTE" },
                    label = { Text("Cortes") }
                )
                FilterChip(
                    selected = selectedFilter == "REPOSICION",
                    onClick = { selectedFilter = "REPOSICION" },
                    label = { Text("Reposiciones") }
                )
            }

            if (isLoading) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else if (errorMessage != null) {
                Text(text = errorMessage ?: "", color = MaterialTheme.colorScheme.error)
            } else if (trabajosFiltrados.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("No se encontraron trabajos")
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(trabajosFiltrados) { trabajo ->
                        TrabajoItemCard(trabajo = trabajo, onClick = { onNavigateToDetail(trabajo.id) })
                    }
                }
            }
        }
    }
}

@Composable
fun TrabajoItemCard(trabajo: Trabajo, onClick: () -> Unit) {
    val context = LocalContext.current
    Card(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(text = "Aviso: ${trabajo.aviso}", style = MaterialTheme.typography.titleMedium)
                Badge {
                    Text(text = trabajo.tipo)
                }
            }
            Text(text = "Cuenta Contrato: ${trabajo.cuentaContrato}", style = MaterialTheme.typography.bodyMedium)
            if (!trabajo.direccion.isNullOrBlank()) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Dirección: ${trabajo.direccion}",
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(
                        onClick = {
                            NavigationHelper.abrirNavegacion(
                                context = context,
                                direccion = trabajo.direccion,
                                localidad = trabajo.localidad,
                                lat = trabajo.coordenadaY?.toDoubleOrNull(),
                                lng = trabajo.coordenadaX?.toDoubleOrNull()
                            )
                        },
                        modifier = Modifier.size(32.dp)
                    ) {
                        Text("🧭", style = MaterialTheme.typography.titleSmall)
                    }
                }
            }
            Text(text = "Fecha: ${trabajo.fecha} ${trabajo.hora ?: ""}", style = MaterialTheme.typography.bodySmall)
            if (!trabajo.accion.isNullOrBlank()) {
                Text(text = "Acción: ${trabajo.accion}", style = MaterialTheme.typography.bodySmall)
            }
            Text(
                text = "Estado: ${trabajo.estadoPlataforma ?: "Pendiente"} | Cuadrilla: ${trabajo.nombreCuadrilla ?: "N/D"}",
                style = MaterialTheme.typography.bodySmall
            )
        }
    }
}
