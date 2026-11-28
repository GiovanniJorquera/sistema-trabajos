package cl.sistematrabajos.app.ui.trabajos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import cl.sistematrabajos.app.model.Trabajo

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrabajosListScreen(
    viewModel: TrabajosViewModel,
    tipoInicial: String? = null,
    vistaInicial: String? = "PENDIENTES",
    onNavigateBack: () -> Unit,
    onNavigateToDetail: (trabajoId: Int) -> Unit
) {
    val miRutaTrabajos by viewModel.miRutaTrabajos.collectAsState()
    val apoyoCuadrillaTrabajos by viewModel.apoyoCuadrillaTrabajos.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    var searchQuery by remember { mutableStateOf("") }
    var selectedFilter by remember { mutableStateOf(tipoInicial) }
    var selectedVista by remember { mutableStateOf(vistaInicial ?: "TODOS") }

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner, selectedFilter, selectedVista) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.cargarTrabajos(tipoFiltro = selectedFilter, vistaFiltro = selectedVista)
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    LaunchedEffect(selectedFilter, selectedVista) {
        viewModel.cargarTrabajos(tipoFiltro = selectedFilter, vistaFiltro = selectedVista)
    }

    val miRutaFiltrados = filtrarTrabajos(miRutaTrabajos, searchQuery)
    val apoyoFiltrados = filtrarTrabajos(apoyoCuadrillaTrabajos, searchQuery)

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        when (selectedVista) {
                            "REALIZADOS" -> "Trabajos Realizados"
                            "FALLIDAS" -> "Trabajos Fallidos"
                            "PENDIENTES" -> "Trabajos Pendientes"
                            else -> "Mis Trabajos"
                        }
                    )
                },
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
                .consumeWindowInsets(innerPadding)
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            OutlinedTextField(
                value = searchQuery,
                onValueChange = { searchQuery = it },
                label = { Text("Buscar por Aviso o Cuenta Contrato") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = selectedVista == "PENDIENTES",
                    onClick = { selectedVista = "PENDIENTES" },
                    label = { Text("Pendientes") }
                )
                FilterChip(
                    selected = selectedVista == "REALIZADOS",
                    onClick = { selectedVista = "REALIZADOS" },
                    label = { Text("Realizados") }
                )
                FilterChip(
                    selected = selectedVista == "FALLIDAS",
                    onClick = { selectedVista = "FALLIDAS" },
                    label = { Text("Fallidas") }
                )
                FilterChip(
                    selected = selectedVista == "TODOS",
                    onClick = { selectedVista = "TODOS" },
                    label = { Text("Todos") }
                )
            }

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                FilterChip(
                    selected = selectedFilter == null,
                    onClick = { selectedFilter = null },
                    label = { Text("Todos") }
                )
                FilterChip(
                    selected = selectedFilter == "LECTURA",
                    onClick = { selectedFilter = "LECTURA" },
                    label = { Text("Lecturas") }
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
            } else if (miRutaFiltrados.isEmpty() && apoyoFiltrados.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text(
                        if (selectedVista == "REALIZADOS") {
                            "Aún no hay trabajos realizados"
                        } else {
                            "No se encontraron trabajos"
                        }
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (miRutaFiltrados.isNotEmpty()) {
                        item(key = "header_mi_ruta") {
                            RutaSectionHeader(
                                titulo = "Mi Ruta",
                                cantidad = miRutaFiltrados.size,
                                esApoyo = false
                            )
                        }
                        items(miRutaFiltrados, key = { "mi_ruta_${it.id}" }) { trabajo ->
                            TrabajoItemCard(
                                trabajo = trabajo,
                                esApoyo = false,
                                onClick = { onNavigateToDetail(trabajo.id) }
                            )
                        }
                    }

                    if (apoyoFiltrados.isNotEmpty()) {
                        item(key = "header_apoyo") {
                            Spacer(modifier = Modifier.height(8.dp))
                            RutaSectionHeader(
                                titulo = "Apoyo a Cuadrilla",
                                cantidad = apoyoFiltrados.size,
                                esApoyo = true
                            )
                        }
                        items(apoyoFiltrados, key = { "apoyo_${it.id}" }) { trabajo ->
                            TrabajoItemCard(
                                trabajo = trabajo,
                                esApoyo = true,
                                onClick = { onNavigateToDetail(trabajo.id) }
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun RutaSectionHeader(titulo: String, cantidad: Int, esApoyo: Boolean) {
    Surface(
        color = if (esApoyo) {
            MaterialTheme.colorScheme.secondaryContainer
        } else {
            MaterialTheme.colorScheme.primaryContainer
        },
        shape = MaterialTheme.shapes.small,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = titulo,
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
            Badge {
                Text(text = cantidad.toString())
            }
        }
    }
}

@Composable
fun TrabajoItemCard(trabajo: Trabajo, esApoyo: Boolean = false, onClick: () -> Unit) {
    val esRealizado = trabajo.resultado?.trim()?.uppercase() == "COMPLETADO"
    val cardColors = if (esRealizado) {
        CardDefaults.cardColors(
            containerColor = Color(0xFFDCFCE7),
            contentColor = Color(0xFF14532D)
        )
    } else {
        CardDefaults.cardColors()
    }

    Card(
        colors = cardColors,
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "Aviso: ${trabajo.aviso}",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = if (esRealizado) FontWeight.Bold else FontWeight.Medium
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    if (esApoyo && !trabajo.trabajadorNombre.isNullOrBlank()) {
                        SuggestionChip(
                            onClick = {},
                            label = { Text(trabajo.trabajadorNombre, style = MaterialTheme.typography.labelSmall) }
                        )
                    }
                    if (esRealizado) {
                        Badge(
                            containerColor = Color(0xFF16A34A),
                            contentColor = Color.White
                        ) {
                            Text(text = "REALIZADO")
                        }
                    }
                    Badge {
                        Text(text = trabajo.tipo)
                    }
                }
            }
            Text(text = "Cuenta Contrato: ${trabajo.cuentaContrato}", style = MaterialTheme.typography.bodyMedium)
            if (!trabajo.direccion.isNullOrBlank()) {
                Text(text = "Dirección: ${trabajo.direccion}", style = MaterialTheme.typography.bodySmall)
            }
            Text(text = "Fecha: ${trabajo.fecha} ${trabajo.hora ?: ""}", style = MaterialTheme.typography.bodySmall)
            if (!trabajo.accion.isNullOrBlank()) {
                Text(text = "Acción: ${trabajo.accion}", style = MaterialTheme.typography.bodySmall)
            }
            Text(
                text = "Resultado: ${trabajo.resultado ?: "PENDIENTE"} | Cuadrilla: ${trabajo.nombreCuadrilla ?: "N/D"}",
                style = MaterialTheme.typography.bodySmall,
                fontWeight = if (esRealizado) FontWeight.SemiBold else FontWeight.Normal
            )
        }
    }
}

private fun filtrarTrabajos(lista: List<Trabajo>, searchQuery: String): List<Trabajo> {
    if (searchQuery.isBlank()) return lista
    return lista.filter { trabajo ->
        trabajo.aviso.contains(searchQuery, ignoreCase = true) ||
            trabajo.cuentaContrato.contains(searchQuery, ignoreCase = true)
    }
}
