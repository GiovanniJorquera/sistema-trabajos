package cl.sistematrabajos.app.ui.detail

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.BorderStroke
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import cl.sistematrabajos.app.data.local.GpsLocationProvider
import cl.sistematrabajos.app.data.local.EstadoSync
import com.google.android.gms.common.api.ApiException
import kotlinx.coroutines.launch

@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun TrabajoDetailScreen(
    viewModel: TrabajoDetailViewModel,
    onNavigateBack: () -> Unit
) {
    val trabajo by viewModel.trabajo.collectAsState()
    val motivosFallo by viewModel.motivosFallo.collectAsState()
    val isSaving by viewModel.isSaving.collectAsState()
    val feedbackMessage by viewModel.feedbackMessage.collectAsState()
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val locationProvider = remember(context) { GpsLocationProvider(context) }

    var resultado by remember(trabajo?.id) {
        mutableStateOf(
            if (trabajo?.resultado == "FALLIDO") "FALLIDO" else "COMPLETADO"
        )
    }
    var lecturaMedidor by remember(trabajo?.id) { mutableStateOf(trabajo?.lecturaMedidor.orEmpty()) }
    var numeroSello by remember(trabajo?.id) { mutableStateOf(trabajo?.numeroSello.orEmpty()) }
    var motivoFalloId by remember(trabajo?.id) { mutableStateOf(trabajo?.motivoFalloId) }
    var observacionFallo by remember(trabajo?.id) { mutableStateOf(trabajo?.observacionFallo.orEmpty()) }
    var motivoMenuAbierto by remember { mutableStateOf(false) }
    var capturandoUbicacion by remember { mutableStateOf(false) }

    fun obtenerUbicacionYGuardar() {
        coroutineScope.launch {
            capturandoUbicacion = true
            try {
                val location = locationProvider.obtenerUbicacionActual()
                if (location == null) {
                    viewModel.mostrarMensaje("No se pudo obtener la ubicación GPS. Intenta nuevamente.")
                } else {
                    viewModel.guardarResultado(
                        resultado = resultado,
                        lecturaMedidor = lecturaMedidor,
                        numeroSello = numeroSello,
                        motivoFalloId = motivoFalloId,
                        observacionFallo = observacionFallo,
                        latitud = location.latitude,
                        longitud = location.longitude
                    )
                }
            } catch (_: SecurityException) {
                viewModel.mostrarMensaje("Permite el acceso a la ubicación para guardar el cierre.")
            } catch (_: ApiException) {
                viewModel.mostrarMensaje("Falló la lectura de ubicación. Verifica el GPS e inténtalo otra vez.")
            } finally {
                capturandoUbicacion = false
            }
        }
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        if (permissions.values.any { it }) {
            obtenerUbicacionYGuardar()
        } else {
            viewModel.mostrarMensaje("Se requiere permiso de ubicación para registrar el resultado.")
        }
    }

    fun guardar() {
        val fineGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (fineGranted || coarseGranted) {
            obtenerUbicacionYGuardar()
        } else {
            permissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Cierre del trabajo") },
                navigationIcon = {
                    androidx.compose.material3.TextButton(onClick = onNavigateBack) {
                        Text("Atrás")
                    }
                }
            )
        },
        bottomBar = {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 22.dp, vertical = 10.dp),
                shape = RoundedCornerShape(32.dp),
                color = MaterialTheme.colorScheme.inverseSurface.copy(alpha = 0.94f),
                contentColor = MaterialTheme.colorScheme.inverseOnSurface,
                shadowElevation = 12.dp,
                border = BorderStroke(
                    1.dp,
                    MaterialTheme.colorScheme.outline.copy(alpha = 0.2f)
                )
            ) {
                Button(
                    onClick = ::guardar,
                    enabled = !isSaving && !capturandoUbicacion &&
                        (resultado != "FALLIDO" || motivosFallo.isNotEmpty()),
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(6.dp),
                    shape = RoundedCornerShape(999.dp)
                ) {
                    if (isSaving || capturandoUbicacion) {
                        CircularProgressIndicator(
                            modifier = Modifier.height(18.dp),
                            strokeWidth = 2.dp
                        )
                        Spacer(Modifier.width(8.dp))
                    }
                    Text(
                        when {
                            capturandoUbicacion -> "Obteniendo ubicación..."
                            isSaving -> "Guardando..."
                            else -> "Guardar y sincronizar"
                        }
                    )
                }
            }
        }
    ) { innerPadding ->
        if (trabajo == null) {
            Box(
                modifier = Modifier.fillMaxSize().padding(innerPadding),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator()
            }
        } else {
            val item = requireNotNull(trabajo)
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.large,
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f)
                    )
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(7.dp)
                    ) {
                        Text("AVISO ${item.aviso}", style = MaterialTheme.typography.labelLarge)
                        Text(item.tipo, style = MaterialTheme.typography.headlineSmall)
                        HorizontalDivider()
                        Text("Cuenta contrato: ${item.cuentaContrato}")
                        if (!item.direccion.isNullOrBlank()) Text(item.direccion)
                        if (!item.localidad.isNullOrBlank()) Text(item.localidad)
                        if (!item.medidor.isNullOrBlank()) Text("Medidor: ${item.medidor}")
                        Text("Cuadrilla: ${item.nombreCuadrilla ?: "N/D"}")
                        Text("Fecha programada: ${item.fecha ?: "N/D"} ${item.hora.orEmpty()}")
                        Text("Resultado: ${item.resultado ?: "PENDIENTE"}")
                        Text(
                            if (item.estadoSync == EstadoSync.PENDIENTE_SYNC) {
                                "Pendiente de sincronización"
                            } else {
                                "Datos descargados"
                            },
                            color = if (item.estadoSync == EstadoSync.PENDIENTE_SYNC) {
                                MaterialTheme.colorScheme.tertiary
                            } else {
                                MaterialTheme.colorScheme.onSurfaceVariant
                            },
                            style = MaterialTheme.typography.labelMedium
                        )
                    }
                }

                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = MaterialTheme.shapes.large,
                    colors = CardDefaults.cardColors(
                        containerColor = MaterialTheme.colorScheme.surface.copy(alpha = 0.94f)
                    )
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Text("Registrar resultado", style = MaterialTheme.typography.titleLarge)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            FilterChip(
                                selected = resultado == "COMPLETADO",
                                onClick = {
                                    resultado = "COMPLETADO"
                                    viewModel.limpiarMensaje()
                                },
                                label = { Text("Completado") }
                            )
                            FilterChip(
                                selected = resultado == "FALLIDO",
                                onClick = {
                                    resultado = "FALLIDO"
                                    viewModel.limpiarMensaje()
                                },
                                label = { Text("Fallido") }
                            )
                        }

                        if (resultado == "COMPLETADO") {
                            OutlinedTextField(
                                value = lecturaMedidor,
                                onValueChange = { lecturaMedidor = it.take(50) },
                                label = { Text("Lectura del medidor") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true
                            )
                            OutlinedTextField(
                                value = numeroSello,
                                onValueChange = { numeroSello = it.take(50) },
                                label = { Text("Número de sello") },
                                modifier = Modifier.fillMaxWidth(),
                                singleLine = true
                            )
                        } else {
                            val motivoSeleccionado = motivosFallo.firstOrNull { it.id == motivoFalloId }
                            Box(modifier = Modifier.fillMaxWidth()) {
                                OutlinedButton(
                                    onClick = { motivoMenuAbierto = true },
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(motivoSeleccionado?.descripcion ?: "Seleccionar motivo de fallo")
                                }
                                DropdownMenu(
                                    expanded = motivoMenuAbierto,
                                    onDismissRequest = { motivoMenuAbierto = false }
                                ) {
                                    motivosFallo.forEach { motivo ->
                                        DropdownMenuItem(
                                            text = { Text(motivo.descripcion) },
                                            onClick = {
                                                motivoFalloId = motivo.id
                                                motivoMenuAbierto = false
                                            }
                                        )
                                    }
                                }
                            }
                            if (motivosFallo.isEmpty()) {
                                Text(
                                    "No hay motivos descargados para este tipo de orden. Conéctate y actualiza las asignaciones.",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }
                            OutlinedTextField(
                                value = observacionFallo,
                                onValueChange = { observacionFallo = it.take(255) },
                                label = { Text("Observación (opcional)") },
                                modifier = Modifier.fillMaxWidth(),
                                minLines = 2,
                                maxLines = 4
                            )
                        }

                        Text(
                            "Se guardará la fecha, hora y ubicación actual del dispositivo.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (feedbackMessage != null) {
                            Text(
                                text = feedbackMessage.orEmpty(),
                                color = if (feedbackMessage.orEmpty().startsWith("Resultado guardado")) {
                                    MaterialTheme.colorScheme.primary
                                } else {
                                    MaterialTheme.colorScheme.error
                                },
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }
                }
            }
        }
    }
}
