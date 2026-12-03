package cl.sistematrabajos.app.ui.home

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    viewModel: HomeViewModel,
    onNavigateToTrabajos: (tipo: String?, vista: String?) -> Unit,
    onLogout: () -> Unit
) {
    val usuarioNombre by viewModel.usuarioNombreFlow.collectAsState(initial = "Trabajador")
    val cuadrillaNombre by viewModel.cuadrillaNombre.collectAsState()
    val trabajosPendientes by viewModel.trabajosPendientes.collectAsState()
    val realizadosCount by viewModel.realizadosCount.collectAsState()
    val fallidasCount by viewModel.fallidasCount.collectAsState()
    val sync by viewModel.estadoSync.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    val lifecycleOwner = LocalLifecycleOwner.current
    DisposableEffect(lifecycleOwner) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                viewModel.cargarResumen()
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    val cantidadPendientes = trabajosPendientes.size
    val lecturasCount = trabajosPendientes.count { it.tipo.trim().uppercase() == "LECTURA" }
    val cortesCount = trabajosPendientes.count { it.tipo.trim().uppercase() == "CORTE" }
    val reposicionesCount = trabajosPendientes.count {
        val t = it.tipo.trim().uppercase()
        t == "REPOSICION" || t == "REPOSICIÓN"
    }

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
                .padding(16.dp)
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "¡Hola, ${usuarioNombre ?: "Trabajador"}!",
                        style = MaterialTheme.typography.titleLarge
                    )
                    Text(
                        text = "Cuadrilla: $cuadrillaNombre",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Text(
                        text = viewModel.fechaActual,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }

            if (sync.pendientes + sync.sincronizados + sync.intervenciones + sync.reintentos > 0) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.secondaryContainer
                    )
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        if (sync.activo) Text("Sincronizando cierres…")
                        if (sync.pendientes > 0) Text("${sync.pendientes} guardados en el dispositivo, pendientes de envío")
                        if (sync.reintentos > 0) Text("${sync.reintentos} pendientes de reintento automático")
                        if (sync.intervenciones > 0) Text("${sync.intervenciones} requieren ayuda de soporte")
                        if (sync.sincronizados > 0) Text("${sync.sincronizados} cierres sincronizados")
                    }
                }
            }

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
                    Button(
                        onClick = { viewModel.cargarResumen() },
                        enabled = !isLoading
                    ) {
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
                    onClick = { onNavigateToTrabajos(null, "PENDIENTES") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Pendientes ($cantidadPendientes)")
                }
                Button(
                    onClick = { onNavigateToTrabajos("LECTURA", "PENDIENTES") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Lecturas ($lecturasCount)")
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { onNavigateToTrabajos("CORTE", "PENDIENTES") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Cortes ($cortesCount)")
                }
                Button(
                    onClick = { onNavigateToTrabajos("REPOSICION", "PENDIENTES") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Reposic. ($reposicionesCount)")
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = { onNavigateToTrabajos(null, "REALIZADOS") },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color(0xFF16A34A),
                        contentColor = Color.White
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Realizados ($realizadosCount)")
                }
                OutlinedButton(
                    onClick = { onNavigateToTrabajos(null, "FALLIDAS") },
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Fallidas ($fallidasCount)")
                }
            }

            OutlinedButton(
                onClick = { onNavigateToTrabajos(null, "TODOS") },
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Ver Todos")
            }
        }
    }
}
