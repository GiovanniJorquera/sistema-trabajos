package cl.sistematrabajos.app.ui.detail

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrabajoDetailScreen(
    viewModel: TrabajoDetailViewModel,
    onNavigateBack: () -> Unit
) {
    val context = LocalContext.current
    val trabajo by viewModel.trabajo.collectAsState()
    val motivosFallo by viewModel.motivosFallo.collectAsState()
    val resultadoSeleccionado by viewModel.resultadoSeleccionado.collectAsState()
    val lecturaMedidor by viewModel.lecturaMedidor.collectAsState()
    val numeroSello by viewModel.numeroSello.collectAsState()
    val motivoFalloSeleccionado by viewModel.motivoFalloSeleccionado.collectAsState()
    val observacionFallo by viewModel.observacionFallo.collectAsState()
    val fotoUri by viewModel.fotoUri.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val guardando by viewModel.guardando.collectAsState()
    val guardadoExitoso by viewModel.guardadoExitoso.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        viewModel.setFotoUri(uri)
    }

    var expandedMotivos by remember { mutableStateOf(false) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Detalle y Resolución") },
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
        ) {
            if (isLoading) {
                CircularProgressIndicator(modifier = Modifier.align(Alignment.Center))
            } else if (trabajo != null) {
                val t = trabajo!!
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    // 1. Tarjeta Resumen del Trabajo
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Aviso: ${t.aviso}",
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.Bold
                                )
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = if (t.tipo == "CORTE") Color(0xFFFFEBEE) else Color(0xFFE8F5E9)
                                ) {
                                    Text(
                                        text = t.tipo,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                        style = MaterialTheme.typography.labelMedium,
                                        color = if (t.tipo == "CORTE") Color(0xFFC62828) else Color(0xFF2E7D32),
                                        fontWeight = FontWeight.Bold
                                    )
                                }
                            }
                            HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                            Text(text = "Cuenta: ${t.cuentaContrato}", style = MaterialTheme.typography.bodyMedium)
                            if (!t.direccion.isNullOrBlank()) {
                                Text(text = "Dirección: ${t.direccion}", style = MaterialTheme.typography.bodyMedium)
                            }
                            if (!t.localidad.isNullOrBlank()) {
                                Text(text = "Comuna: ${t.localidad}", style = MaterialTheme.typography.bodyMedium)
                            }
                            if (!t.medidor.isNullOrBlank()) {
                                Text(text = "Medidor registrado: ${t.medidor}", style = MaterialTheme.typography.bodyMedium)
                            }
                            Text(text = "Fecha: ${t.fecha} ${t.hora ?: ""}", style = MaterialTheme.typography.bodySmall)

                            if (t.pendienteSincronizacion) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = Color(0xFFFFF3E0),
                                    modifier = Modifier.padding(top = 4.dp)
                                ) {
                                    Text(
                                        text = "⏳ Guardado local (pendiente de sincronización en lote)",
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                        style = MaterialTheme.typography.bodySmall,
                                        color = Color(0xFFE65100)
                                    )
                                }
                            }
                        }
                    }

                    // 2. Formulario de Resolución Operativa (Offline-First)
                    Card(
                        modifier = Modifier.fillMaxWidth(),
                        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            Text(
                                text = "Registro de Resultado en Terreno",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.SemiBold
                            )

                            // Selector Segmentado de Resolución: COMPLETADO vs FALLIDO
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(MaterialTheme.colorScheme.surfaceVariant),
                                horizontalArrangement = Arrangement.SpaceEvenly
                            ) {
                                Button(
                                    onClick = { viewModel.setResultado("COMPLETADO") },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (resultadoSeleccionado == "COMPLETADO") Color(0xFF2E7D32) else Color.Transparent,
                                        contentColor = if (resultadoSeleccionado == "COMPLETADO") Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                ) {
                                    Text("✓ COMPLETADO")
                                }
                                Button(
                                    onClick = { viewModel.setResultado("FALLIDO") },
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(8.dp),
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = if (resultadoSeleccionado == "FALLIDO") Color(0xFFC62828) else Color.Transparent,
                                        contentColor = if (resultadoSeleccionado == "FALLIDO") Color.White else MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                ) {
                                    Text("✕ FALLIDO")
                                }
                            }

                            if (resultadoSeleccionado == "COMPLETADO") {
                                OutlinedTextField(
                                    value = lecturaMedidor,
                                    onValueChange = { viewModel.setLecturaMedidor(it) },
                                    label = { Text("Lectura de Medidor *") },
                                    modifier = Modifier.fillMaxWidth(),
                                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                    singleLine = true
                                )

                                OutlinedTextField(
                                    value = numeroSello,
                                    onValueChange = { viewModel.setNumeroSello(it) },
                                    label = { Text("Número de Sello") },
                                    modifier = Modifier.fillMaxWidth(),
                                    singleLine = true
                                )
                            } else {
                                // Flujo FALLIDO con Catálogo Canónico (ADR 0003)
                                ExposedDropdownMenuBox(
                                    expanded = expandedMotivos,
                                    onExpandedChange = { expandedMotivos = it }
                                ) {
                                    val motivoActual = motivosFallo.find { it.codigo == motivoFalloSeleccionado }
                                    OutlinedTextField(
                                        value = motivoActual?.descripcion ?: "Seleccione motivo contractual...",
                                        onValueChange = {},
                                        readOnly = true,
                                        label = { Text("Motivo de Fallo *") },
                                        trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expandedMotivos) },
                                        modifier = Modifier
                                            .menuAnchor()
                                            .fillMaxWidth()
                                    )

                                    ExposedDropdownMenu(
                                        expanded = expandedMotivos,
                                        onDismissRequest = { expandedMotivos = false }
                                    ) {
                                        motivosFallo.forEach { motivo ->
                                            DropdownMenuItem(
                                                text = { Text(motivo.descripcion) },
                                                onClick = {
                                                    viewModel.setMotivoFallo(motivo.codigo)
                                                    expandedMotivos = false
                                                }
                                            )
                                        }
                                    }
                                }

                                OutlinedTextField(
                                    value = observacionFallo,
                                    onValueChange = { viewModel.setObservacionFallo(it) },
                                    label = { Text("Observación adicional") },
                                    modifier = Modifier.fillMaxWidth(),
                                    maxLines = 3
                                )
                            }

                            // Adjuntar Evidencia Fotográfica (Compresión local ~300-500 KB)
                            OutlinedButton(
                                onClick = { photoPickerLauncher.launch("image/*") },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (fotoUri != null) "📷 Foto seleccionada (cambiar)" else "📷 Adjuntar Evidencia Fotográfica")
                            }

                            if (fotoUri != null) {
                                Text(
                                    text = "Archivo preparado para compresión y encolado.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = Color(0xFF2E7D32)
                                )
                            }

                            if (errorMessage != null) {
                                Text(
                                    text = errorMessage ?: "",
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }

                            if (guardadoExitoso) {
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = Color(0xFFE8F5E9),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Text(
                                        text = "✓ ¡Resultado guardado localmente! Se sincronizará en lote automáticamente.",
                                        modifier = Modifier.padding(12.dp),
                                        color = Color(0xFF2E7D32),
                                        style = MaterialTheme.typography.bodyMedium
                                    )
                                }
                            }

                            Button(
                                onClick = { viewModel.guardarResolucion(context) },
                                modifier = Modifier.fillMaxWidth(),
                                enabled = !guardando,
                                shape = RoundedCornerShape(8.dp)
                            ) {
                                if (guardando) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(20.dp),
                                        color = MaterialTheme.colorScheme.onPrimary
                                    )
                                } else {
                                    Text("Guardar y Encolar Resolución")
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
