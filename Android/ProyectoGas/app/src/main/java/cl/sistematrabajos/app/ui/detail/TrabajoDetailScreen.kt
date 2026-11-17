package cl.sistematrabajos.app.ui.detail

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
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
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import cl.sistematrabajos.app.util.CameraUtils
import cl.sistematrabajos.app.util.LocationHelper
import cl.sistematrabajos.app.util.NavigationHelper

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
    val coordenadasCapturadas by viewModel.coordenadasCapturadas.collectAsState()
    val gpsAdvertencia by viewModel.gpsAdvertencia.collectAsState()
    val ocrProcesando by viewModel.ocrProcesando.collectAsState()
    val ocrSugerencia by viewModel.ocrSugerencia.collectAsState()

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        val fineGranted = permissions[Manifest.permission.ACCESS_FINE_LOCATION] == true
        val coarseGranted = permissions[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (fineGranted || coarseGranted) {
            viewModel.actualizarUbicacion(context)
        }
    }

    LaunchedEffect(Unit) {
        if (!LocationHelper.tienePermisoUbicacion(context)) {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        } else {
            viewModel.actualizarUbicacion(context)
        }
    }

    var currentPhotoUri by remember { mutableStateOf<Uri?>(null) }

    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture()
    ) { success: Boolean ->
        if (success && currentPhotoUri != null) {
            viewModel.setFotoUri(currentPhotoUri)
            viewModel.ejecutarOcrEnFoto(context)
        }
    }

    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission()
    ) { isGranted: Boolean ->
        if (isGranted) {
            val (uri, _) = CameraUtils.crearUriTemporalCaptura(context)
            currentPhotoUri = uri
            takePictureLauncher.launch(uri)
        } else {
            viewModel.setErrorMessage("Se requiere permiso de cámara para capturar la evidencia in situ.")
        }
    }

    val dispararCamara = {
        val permissionCheck = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA)
        if (permissionCheck == PackageManager.PERMISSION_GRANTED) {
            val (uri, _) = CameraUtils.crearUriTemporalCaptura(context)
            currentPhotoUri = uri
            takePictureLauncher.launch(uri)
        } else {
            cameraPermissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    val previewBitmap = remember(fotoUri) {
        fotoUri?.let { uri ->
            try {
                context.contentResolver.openInputStream(uri)?.use { stream ->
                    val options = BitmapFactory.Options().apply { inSampleSize = 2 }
                    BitmapFactory.decodeStream(stream, null, options)
                }
            } catch (e: Exception) {
                null
            }
        }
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
                                Row(
                                    modifier = Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(text = "Dirección: ${t.direccion}", style = MaterialTheme.typography.bodyMedium)
                                        if (!t.localidad.isNullOrBlank()) {
                                            Text(text = "Comuna: ${t.localidad}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                    }
                                    FilledTonalButton(
                                        onClick = {
                                            NavigationHelper.abrirNavegacion(
                                                context = context,
                                                direccion = t.direccion,
                                                localidad = t.localidad,
                                                lat = t.coordenadaY?.toDoubleOrNull(),
                                                lng = t.coordenadaX?.toDoubleOrNull()
                                            )
                                        },
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    ) {
                                        Text("🧭 Cómo llegar", style = MaterialTheme.typography.labelMedium)
                                    }
                                }
                            } else if (!t.localidad.isNullOrBlank()) {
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

                            // Evidencia Fotográfica con Cámara en Terreno (Ticket 09)
                            Card(
                                modifier = Modifier.fillMaxWidth(),
                                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text(
                                            text = "Evidencia Fotográfica",
                                            style = MaterialTheme.typography.titleSmall,
                                            fontWeight = FontWeight.Bold
                                        )
                                        if (fotoUri != null) {
                                            Surface(
                                                shape = RoundedCornerShape(12.dp),
                                                color = Color(0xFFE8F5E9)
                                            ) {
                                                Text(
                                                    text = "✓ Capturada",
                                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                                    style = MaterialTheme.typography.labelSmall,
                                                    color = Color(0xFF2E7D32),
                                                    fontWeight = FontWeight.Bold
                                                )
                                            }
                                        }
                                    }

                                    if (previewBitmap != null) {
                                        Image(
                                            bitmap = previewBitmap.asImageBitmap(),
                                            contentDescription = "Vista previa evidencia en terreno",
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .height(180.dp)
                                                .clip(RoundedCornerShape(8.dp)),
                                            contentScale = ContentScale.Crop
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                                        ) {
                                            OutlinedButton(
                                                onClick = dispararCamara,
                                                modifier = Modifier.weight(1f)
                                            ) {
                                                Text("📷 Tomar otra")
                                            }
                                            OutlinedButton(
                                                onClick = { viewModel.removerFoto() },
                                                colors = ButtonDefaults.outlinedButtonColors(contentColor = MaterialTheme.colorScheme.error)
                                            ) {
                                                Text("Eliminar")
                                            }
                                        }

                                        // Asistencia OCR On-Device con Google ML Kit (Ticket 12)
                                        if (ocrProcesando) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.Center,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                CircularProgressIndicator(modifier = Modifier.size(16.dp))
                                                Spacer(modifier = Modifier.width(8.dp))
                                                Text(
                                                    text = "Reconociendo medidor y sellos offline...",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.primary
                                                )
                                            }
                                        } else {
                                            TextButton(
                                                onClick = { viewModel.ejecutarOcrEnFoto(context) },
                                                modifier = Modifier.fillMaxWidth()
                                            ) {
                                                Text("🔍 Re-escanear números con OCR")
                                            }
                                        }

                                        if (ocrSugerencia != null) {
                                            val ocr = ocrSugerencia!!
                                            if (ocr.posiblesLecturas.isNotEmpty() || ocr.posiblesSellos.isNotEmpty()) {
                                                Surface(
                                                    shape = RoundedCornerShape(8.dp),
                                                    color = Color(0xFFE3F2FD),
                                                    modifier = Modifier.fillMaxWidth()
                                                ) {
                                                    Column(
                                                        modifier = Modifier.padding(10.dp),
                                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                                    ) {
                                                        Text(
                                                            text = "⚡ Sugerencias detectadas por OCR:",
                                                            style = MaterialTheme.typography.labelMedium,
                                                            color = Color(0xFF0D47A1),
                                                            fontWeight = FontWeight.Bold
                                                        )
                                                        if (ocr.posiblesLecturas.isNotEmpty()) {
                                                            Row(
                                                                verticalAlignment = Alignment.CenterVertically,
                                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                            ) {
                                                                Text("Lectura:", style = MaterialTheme.typography.bodySmall)
                                                                ocr.posiblesLecturas.forEach { lectura ->
                                                                    SuggestionChip(
                                                                        onClick = { viewModel.aplicarLecturaOcr(lectura) },
                                                                        label = { Text(lectura) }
                                                                    )
                                                                }
                                                            }
                                                        }
                                                        if (ocr.posiblesSellos.isNotEmpty()) {
                                                            Row(
                                                                verticalAlignment = Alignment.CenterVertically,
                                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                                            ) {
                                                                Text("Sello:", style = MaterialTheme.typography.bodySmall)
                                                                ocr.posiblesSellos.forEach { sello ->
                                                                    SuggestionChip(
                                                                        onClick = { viewModel.aplicarSelloOcr(sello) },
                                                                        label = { Text(sello) }
                                                                    )
                                                                }
                                                            }
                                                        }
                                                    }
                                                }
                                            }
                                        }
                                    } else {
                                        Button(
                                            onClick = dispararCamara,
                                            modifier = Modifier.fillMaxWidth(),
                                            shape = RoundedCornerShape(8.dp)
                                        ) {
                                            Text("📷 Tomar Foto con Cámara")
                                        }
                                        Text(
                                            text = "Captura obligatoria in situ para corte o fallo contractual.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }

                            // Estado de Geolocalización GPS en Terreno (Ticket 10)
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = if (coordenadasCapturadas != null) Color(0xFFF1F8E9) else Color(0xFFFFF8E1),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 8.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    if (coordenadasCapturadas != null) {
                                        val coords = coordenadasCapturadas!!
                                        Text(
                                            text = "📍 GPS listo (${String.format(java.util.Locale.US, "%.5f", coords.first)}, ${String.format(java.util.Locale.US, "%.5f", coords.second)})",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = Color(0xFF33691E),
                                            fontWeight = FontWeight.Medium
                                        )
                                    } else {
                                        Text(
                                            text = gpsAdvertencia ?: "📍 Obteniendo ubicación GPS...",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = Color(0xFFE65100)
                                        )
                                        TextButton(onClick = { viewModel.actualizarUbicacion(context) }) {
                                            Text("Reintentar", style = MaterialTheme.typography.labelSmall)
                                        }
                                    }
                                }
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
