package cl.sistematrabajos.app.ui.detail

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import cl.sistematrabajos.app.media.ImageDecodeHelper
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TrabajoDetailScreen(
    viewModel: TrabajoDetailViewModel,
    onNavigateBack: () -> Unit
) {
    val context = LocalContext.current
    val trabajo by viewModel.trabajo.collectAsState()
    val isLoading by viewModel.isLoading.collectAsState()
    val isSubmitting by viewModel.isSubmitting.collectAsState()
    val errorMessage by viewModel.errorMessage.collectAsState()
    val formState by viewModel.formState.collectAsState()
    val acciones by viewModel.accionesDisponibles.collectAsState()
    val cierreConfirmado by viewModel.cierreConfirmado.collectAsState()

    var showCamera by remember { mutableStateOf(false) }
    var permissionError by remember { mutableStateOf<String?>(null) }

    val permissionsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val cameraGranted = grants[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (cameraGranted) {
            permissionError = null
            showCamera = true
        } else {
            permissionError = "Se requiere permiso de cámara para capturar la evidencia y leer el medidor."
        }
    }

    if (showCamera) {
        MeterCameraCapture(
            onPhotoWithOcrCaptured = { path, suggested ->
                viewModel.onPhotoCaptured(path, suggested)
                showCamera = false
            },
            onCancel = { showCamera = false }
        )
        return
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Cierre en Terreno") },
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
                .consumeWindowInsets(innerPadding)
                .imePadding()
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
                val esCorte = t.tipo.trim().uppercase() == "CORTE"
                val medidorSistema = t.medidor?.trim().orEmpty()

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    // Resumen del Trabajo
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(text = "Aviso #${t.aviso}", style = MaterialTheme.typography.titleLarge)
                                Badge { Text(t.tipo) }
                            }
                            Text(text = "Cuenta Contrato: ${t.cuentaContrato}", style = MaterialTheme.typography.bodyMedium)
                            if (!t.direccion.isNullOrBlank()) {
                                Text(text = "Dirección: ${t.direccion}", style = MaterialTheme.typography.bodyMedium)
                            }
                            Text(
                                text = "Medidor en sistema: ${medidorSistema.ifEmpty { "(Vacío en Excel)" }}",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Medium
                            )
                            Text(
                                text = "Estado: ${t.estadoPlataforma ?: "Pendiente"} | Cuadrilla: ${t.nombreCuadrilla ?: "N/D"}",
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                    }

                    // 1. Captura OCR y Foto
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "1. Captura de Índice de Consumo (OCR)",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )

                            val fotoPath = formState.fotoPath
                            if (!fotoPath.isNullOrBlank()) {
                                val bitmap by produceState<Bitmap?>(initialValue = null, fotoPath) {
                                    value = withContext(Dispatchers.IO) {
                                        ImageDecodeHelper.decodeSampledRotatedBitmap(fotoPath, 720)
                                    }
                                }
                                if (bitmap != null) {
                                    Image(
                                        bitmap = bitmap!!.asImageBitmap(),
                                        contentDescription = "Foto evidencia del medidor",
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(180.dp),
                                        contentScale = ContentScale.Crop
                                    )
                                }
                                Text(
                                    text = if (formState.ocrSugerido != null) {
                                        "OCR detectó enteros (offline): ${formState.ocrSugerido}"
                                    } else {
                                        "Foto capturada. Ingresa el índice manualmente si aplica."
                                    },
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }

                            Button(
                                onClick = {
                                    permissionsLauncher.launch(
                                        arrayOf(
                                            Manifest.permission.CAMERA,
                                            Manifest.permission.ACCESS_FINE_LOCATION,
                                            Manifest.permission.ACCESS_COARSE_LOCATION
                                        )
                                    )
                                },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    if (formState.fotoPath == null) {
                                        "Escanear Medidor con OCR"
                                    } else {
                                        "Volver a Capturar Foto"
                                    }
                                )
                            }

                            if (permissionError != null) {
                                Text(
                                    text = permissionError!!,
                                    color = MaterialTheme.colorScheme.error,
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }

                            OutlinedTextField(
                                value = formState.indiceConsumo,
                                onValueChange = { viewModel.onIndiceConsumoChanged(it) },
                                label = { Text("Índice de Consumo (enteros)") },
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                singleLine = true,
                                modifier = Modifier.fillMaxWidth(),
                                supportingText = if (formState.corregidoPorTrabajador) {
                                    { Text("Editado manualmente respecto a sugerencia OCR (${formState.ocrSugerido})") }
                                } else null
                            )
                        }
                    }

                    // 2. Validación de Medidor (Catastro)
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "2. Validación de Medidor (Catastro)",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )

                            if (medidorSistema.isNotEmpty()) {
                                Text(
                                    text = "¿El medidor físico coincide con $medidorSistema?",
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    FilterChip(
                                        selected = formState.medidorCoincide == true,
                                        onClick = { viewModel.onMedidorCoincideChanged(true) },
                                        label = { Text("Sí coincide") },
                                        modifier = Modifier.weight(1f)
                                    )
                                    FilterChip(
                                        selected = formState.medidorCoincide == false,
                                        onClick = { viewModel.onMedidorCoincideChanged(false) },
                                        label = { Text("Es otro / Falta") },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                            } else {
                                Text(
                                    text = "El sistema no tiene medidor registrado. Ingresa el medidor físico para enriquecer el catastro:",
                                    style = MaterialTheme.typography.bodySmall
                                )
                            }

                            if (medidorSistema.isEmpty() || formState.medidorCoincide == false) {
                                OutlinedTextField(
                                    value = formState.medidorReal,
                                    onValueChange = { viewModel.onMedidorRealChanged(it) },
                                    label = { Text("N° de Medidor real en terreno") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                                Text(
                                    text = "Se generará alerta de discrepancia / actualización de catastro en web-oficina.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.tertiary
                                )
                            }
                        }
                    }

                    // 3. Acción y Sello
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "3. Acción y Cierre en Terreno",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold
                            )

                            var expanded by remember { mutableStateOf(false) }
                            val selectedObj = acciones.find { it.label == formState.accionSeleccionada }
                            ExposedDropdownMenuBox(
                                expanded = expanded,
                                onExpandedChange = { expanded = !expanded }
                            ) {
                                OutlinedTextField(
                                    value = if (selectedObj != null) "${selectedObj.label} (${selectedObj.resultado})" else "",
                                    onValueChange = {},
                                    readOnly = true,
                                    label = { Text("Acción ejecutada") },
                                    trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
                                    modifier = Modifier
                                        .menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable)
                                        .fillMaxWidth()
                                )
                                ExposedDropdownMenu(
                                    expanded = expanded,
                                    onDismissRequest = { expanded = false }
                                ) {
                                    acciones.forEach { opcion ->
                                        DropdownMenuItem(
                                            text = { Text("${opcion.label} (${opcion.resultado})") },
                                            onClick = {
                                                viewModel.onAccionSelected(opcion.label)
                                                expanded = false
                                            }
                                        )
                                    }
                                }
                            }

                            if (esCorte) {
                                OutlinedTextField(
                                    value = formState.numeroSello,
                                    onValueChange = { viewModel.onNumeroSelloChanged(it) },
                                    label = { Text("Número de Sello (opcional en Corte)") },
                                    singleLine = true,
                                    modifier = Modifier.fillMaxWidth()
                                )
                            }
                        }
                    }

                    if (formState.validationErrors.isNotEmpty()) {
                        Card(
                            modifier = Modifier.fillMaxWidth(),
                            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.errorContainer)
                        ) {
                            Column(modifier = Modifier.padding(12.dp)) {
                                formState.validationErrors.forEach { err ->
                                    Text(
                                        text = "• $err",
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            }
                        }
                    }

                    if (cierreConfirmado != null) {
                        val cierre = cierreConfirmado!!
                        val esCompletado = cierre.resultado.equals("COMPLETADO", ignoreCase = true)
                        AlertDialog(
                            onDismissRequest = onNavigateBack,
                            title = {
                                Text(
                                    text = if (esCompletado) "Trabajo finalizado" else "Cierre registrado",
                                    fontWeight = FontWeight.Bold
                                )
                            },
                            text = {
                                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                    Text(
                                        text = "El cierre del Aviso #${t.aviso} quedó guardado en el dispositivo."
                                    )
                                    Surface(
                                        color = if (esCompletado) Color(0xFFDCFCE7) else MaterialTheme.colorScheme.errorContainer,
                                        shape = MaterialTheme.shapes.small,
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(10.dp),
                                            verticalArrangement = Arrangement.spacedBy(2.dp)
                                        ) {
                                            Text(
                                                text = "${cierre.accion} (${cierre.resultado})",
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (esCompletado) Color(0xFF14532D) else MaterialTheme.colorScheme.onErrorContainer,
                                                style = MaterialTheme.typography.bodyMedium
                                            )
                                            if (!cierre.indiceConsumo.isNullOrBlank()) {
                                                Text(
                                                    text = "Lectura: ${cierre.indiceConsumo}",
                                                    color = if (esCompletado) Color(0xFF166534) else MaterialTheme.colorScheme.onErrorContainer,
                                                    style = MaterialTheme.typography.bodySmall
                                                )
                                            }
                                            val origenGps = if (cierre.gpsStored) "Ubicación almacenada" else "Ubicación reciente"
                                            val precisionGps = cierre.gpsAccuracyMeters?.let { "~" + "%.0f".format(it) + " m" }
                                                ?: "precisión no disponible"
                                            Text(
                                                text = "$origenGps (${cierre.gpsAgeMs / 1000} s, $precisionGps)",
                                                style = MaterialTheme.typography.bodySmall,
                                                color = if (esCompletado) Color(0xFF166534) else MaterialTheme.colorScheme.onErrorContainer
                                            )
                                            Text(
                                                text = "GPS: ${"%.5f".format(cierre.gpsLat)}, ${"%.5f".format(cierre.gpsLng)}",
                                                color = if (esCompletado) Color(0xFF166534) else MaterialTheme.colorScheme.onErrorContainer,
                                                style = MaterialTheme.typography.bodySmall
                                            )
                                        }
                                    }
                                    Text(
                                        text = if (esCompletado) {
                                            "Ya aparece en la pestaña Realizados."
                                        } else {
                                            "Puedes revisarlo en la pestaña Fallidas."
                                        },
                                        style = MaterialTheme.typography.bodySmall
                                    )
                                }
                            },
                            confirmButton = {
                                Button(onClick = onNavigateBack) {
                                    Text("Aceptar")
                                }
                            }
                        )
                    }

                    Button(
                        onClick = { viewModel.confirmarCierre() },
                        enabled = !isSubmitting && cierreConfirmado == null,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(if (isSubmitting) "Capturando GPS y encolando..." else "Cerrar Trabajo y Confirmar")
                    }
                }
            }
        }
    }
}
