package cl.sistematrabajos.app.ui.detail

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.util.Size
import android.view.ViewGroup
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import cl.sistematrabajos.app.ocr.LiveOcrConsensusTracker
import cl.sistematrabajos.app.ocr.OcrReadingExtractor
import kotlinx.coroutines.delay
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import java.util.concurrent.atomic.AtomicReference

private data class BandMetrics(
    val viewWidth: Float,
    val viewHeight: Float,
    val band: ScanBandNormalizedRect
)

@Composable
fun MeterCameraCapture(
    onPhotoWithOcrCaptured: (photoPath: String, ocrSuggested: String?) -> Unit,
    onCancel: () -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var imageCapture by remember { mutableStateOf<ImageCapture?>(null) }
    var cameraProviderRef by remember { mutableStateOf<ProcessCameraProvider?>(null) }
    var cameraRef by remember { mutableStateOf<Camera?>(null) }
    var previewViewRef by remember { mutableStateOf<PreviewView?>(null) }
    var hasFlashUnit by remember { mutableStateOf(false) }
    var torchEnabled by remember { mutableStateOf(false) }
    var zoomRatio by remember { mutableFloatStateOf(1f) }
    var maxZoomRatio by remember { mutableFloatStateOf(2f) }
    var focusPoint by remember { mutableStateOf<Offset?>(null) }
    var isProcessing by remember { mutableStateOf(false) }
    var captureError by remember { mutableStateOf<String?>(null) }
    var previewWidthPx by remember { mutableFloatStateOf(0f) }
    var previewHeightPx by remember { mutableFloatStateOf(0f) }
    var scanBandRect by remember { mutableStateOf<ScanBandNormalizedRect?>(null) }
    var liveCandidate by remember { mutableStateOf<String?>(null) }
    var liveConfirmed by remember { mutableStateOf<String?>(null) }

    val analysisExecutor = remember { Executors.newSingleThreadExecutor() }
    val liveRecognizer = remember { OcrReadingExtractor.createClient() }
    val liveTracker = remember { LiveOcrConsensusTracker(requiredMatches = 2, windowSize = 5) }
    val bandMetricsRef = remember { AtomicReference<BandMetrics?>(null) }
    val isCapturingRef = remember { AtomicBoolean(false) }
    val isLiveAnalyzingRef = remember { AtomicBoolean(false) }
    val lastAnalyzedAtMsRef = remember { AtomicLong(0L) }
    val isDisposedRef = remember { AtomicBoolean(false) }

    fun focusOnPoint(x: Float, y: Float, showIndicator: Boolean) {
        val camera = cameraRef ?: return
        val previewView = previewViewRef ?: return
        if (previewView.width <= 0 || previewView.height <= 0) return
        val point = previewView.meteringPointFactory.createPoint(x, y)
        val action = FocusMeteringAction.Builder(
            point,
            FocusMeteringAction.FLAG_AF or FocusMeteringAction.FLAG_AE
        )
            .setAutoCancelDuration(4, TimeUnit.SECONDS)
            .build()
        camera.cameraControl.startFocusAndMetering(action)
        if (showIndicator) {
            focusPoint = Offset(x, y)
        }
    }

    fun focusOnIntegersZone() {
        val band = scanBandRect ?: return
        if (previewWidthPx <= 0f || previewHeightPx <= 0f) return
        val (nx, ny) = band.integersCenterNormalized()
        focusOnPoint(nx * previewWidthPx, ny * previewHeightPx, showIndicator = false)
    }

    LaunchedEffect(focusPoint) {
        if (focusPoint != null) {
            delay(1200)
            focusPoint = null
        }
    }

    LaunchedEffect(cameraRef, scanBandRect, previewWidthPx, previewHeightPx) {
        if (cameraRef != null && scanBandRect != null && previewWidthPx > 0f && previewHeightPx > 0f) {
            focusOnIntegersZone()
        }
    }

    DisposableEffect(Unit) {
        onDispose {
            isDisposedRef.set(true)
            cameraRef?.cameraControl?.enableTorch(false)
            cameraProviderRef?.unbindAll()
            liveRecognizer.close()
            analysisExecutor.shutdown()
        }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        AndroidView(
            modifier = Modifier
                .fillMaxSize()
                .pointerInput(cameraRef, previewViewRef) {
                    detectTapGestures { offset ->
                        focusOnPoint(offset.x, offset.y, showIndicator = true)
                    }
                },
            factory = { ctx ->
                val previewView = PreviewView(ctx).apply {
                    scaleType = PreviewView.ScaleType.FILL_CENTER
                    layoutParams = ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                }
                previewViewRef = previewView
                val mainExecutor = ContextCompat.getMainExecutor(ctx)
                val cameraProviderFuture = ProcessCameraProvider.getInstance(ctx)
                cameraProviderFuture.addListener({
                    val cameraProvider = cameraProviderFuture.get()
                    cameraProviderRef = cameraProvider
                    val preview = Preview.Builder().build().also {
                        it.setSurfaceProvider(previewView.surfaceProvider)
                    }
                    val capture = ImageCapture.Builder()
                        .setCaptureMode(ImageCapture.CAPTURE_MODE_MAXIMIZE_QUALITY)
                        .build()
                    imageCapture = capture

                    val analysisResolutionSelector = ResolutionSelector.Builder()
                        .setResolutionStrategy(
                            ResolutionStrategy(
                                Size(1280, 960),
                                ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER
                            )
                        )
                        .build()
                    val imageAnalysis = ImageAnalysis.Builder()
                        .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                        .setResolutionSelector(analysisResolutionSelector)
                        .build()

                    imageAnalysis.setAnalyzer(analysisExecutor) { imageProxy ->
                        val metrics = bandMetricsRef.get()
                        val now = System.currentTimeMillis()
                        if (isDisposedRef.get() ||
                            isCapturingRef.get() ||
                            metrics == null ||
                            now - lastAnalyzedAtMsRef.get() < 350L ||
                            !isLiveAnalyzingRef.compareAndSet(false, true)
                        ) {
                            imageProxy.close()
                            return@setAnalyzer
                        }

                        lastAnalyzedAtMsRef.set(now)
                        val orientedBitmap = try {
                            val raw = imageProxy.toBitmap()
                            val rotation = imageProxy.imageInfo.rotationDegrees
                            rotateBitmapIfNeeded(raw, rotation)
                        } catch (_: Exception) {
                            null
                        } finally {
                            imageProxy.close()
                        }

                        if (orientedBitmap == null || isDisposedRef.get()) {
                            orientedBitmap?.recycle()
                            isLiveAnalyzingRef.set(false)
                            return@setAnalyzer
                        }

                        OcrReadingExtractor.recognizeLiveFrame(
                            recognizer = liveRecognizer,
                            orientedFrame = orientedBitmap,
                            viewWidth = metrics.viewWidth,
                            viewHeight = metrics.viewHeight,
                            scanBand = metrics.band
                        ) { detected ->
                            if (!isDisposedRef.get()) {
                                val snapshot = liveTracker.record(detected)
                                mainExecutor.execute {
                                    if (!isDisposedRef.get() && !isCapturingRef.get()) {
                                        liveCandidate = snapshot.latestCandidate
                                        liveConfirmed = snapshot.confirmedReading
                                    }
                                }
                            }
                            isLiveAnalyzingRef.set(false)
                        }
                    }

                    try {
                        cameraProvider.unbindAll()
                        val camera = cameraProvider.bindToLifecycle(
                            lifecycleOwner,
                            CameraSelector.DEFAULT_BACK_CAMERA,
                            preview,
                            capture,
                            imageAnalysis
                        )
                        cameraRef = camera
                        hasFlashUnit = camera.cameraInfo.hasFlashUnit()
                        val zoomState = camera.cameraInfo.zoomState.value
                        if (zoomState != null) {
                            maxZoomRatio = zoomState.maxZoomRatio.coerceAtLeast(1f)
                            zoomRatio = zoomState.zoomRatio.coerceIn(1f, maxZoomRatio)
                        }
                        if (hasFlashUnit && torchEnabled) {
                            camera.cameraControl.enableTorch(true)
                        }
                    } catch (e: Exception) {
                        captureError = "No se pudo iniciar la cámara: ${e.message}"
                    }
                }, mainExecutor)
                previewView
            }
        )

        MeterScanOverlay(
            isProcessing = isProcessing,
            hasFlashUnit = hasFlashUnit,
            torchEnabled = torchEnabled,
            onToggleTorch = {
                val camera = cameraRef ?: return@MeterScanOverlay
                if (!camera.cameraInfo.hasFlashUnit()) return@MeterScanOverlay
                val next = !torchEnabled
                torchEnabled = next
                camera.cameraControl.enableTorch(next)
            },
            zoomRatio = zoomRatio,
            maxZoomRatio = maxZoomRatio,
            onCycleZoom = {
                val camera = cameraRef ?: return@MeterScanOverlay
                val options = listOf(1.0f, 1.5f, 2.0f)
                    .map { it.coerceAtMost(maxZoomRatio) }
                    .distinct()
                    .ifEmpty { listOf(1.0f) }
                val currentIdx = options.indexOfFirst { kotlin.math.abs(it - zoomRatio) < 0.12f }
                val nextZoom = options[(currentIdx + 1) % options.size]
                zoomRatio = nextZoom
                camera.cameraControl.setZoomRatio(nextZoom)
                liveTracker.reset()
                liveCandidate = null
                liveConfirmed = null
                focusOnIntegersZone()
            },
            focusPoint = focusPoint,
            liveCandidate = liveCandidate,
            liveConfirmed = liveConfirmed,
            onBandBoundsChanged = { w, h, rect ->
                previewWidthPx = w
                previewHeightPx = h
                scanBandRect = rect
                bandMetricsRef.set(BandMetrics(w, h, rect))
            }
        )

        Column(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .fillMaxWidth()
                .safeDrawingPadding()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            if (captureError != null) {
                Surface(color = MaterialTheme.colorScheme.errorContainer, shape = MaterialTheme.shapes.small) {
                    Text(
                        text = captureError!!,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.padding(8.dp)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedButton(
                    onClick = {
                        cameraRef?.cameraControl?.enableTorch(false)
                        torchEnabled = false
                        onCancel()
                    },
                    enabled = !isProcessing,
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = Color.Black.copy(alpha = 0.45f),
                        contentColor = Color.White
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Cancelar")
                }
                Button(
                    onClick = {
                        val capture = imageCapture ?: return@Button
                        val lockedLive = liveConfirmed
                        val recentLive = liveCandidate
                        isCapturingRef.set(true)
                        isProcessing = true
                        captureError = null
                        val photoFile = createTempPhotoFile(context)
                        val outputOptions = ImageCapture.OutputFileOptions.Builder(photoFile).build()
                        capture.takePicture(
                            outputOptions,
                            ContextCompat.getMainExecutor(context),
                            object : ImageCapture.OnImageSavedCallback {
                                override fun onImageSaved(outputFileResults: ImageCapture.OutputFileResults) {
                                    cameraRef?.cameraControl?.enableTorch(false)
                                    torchEnabled = false
                                    OcrReadingExtractor.recognizeFromFile(
                                        context = context,
                                        imageFile = photoFile,
                                        viewWidth = previewWidthPx,
                                        viewHeight = previewHeightPx,
                                        scanBand = scanBandRect
                                    ) { stillSuggested, _ ->
                                        val finalSuggested = OcrReadingExtractor.selectBestCandidate(
                                            listOfNotNull(stillSuggested, lockedLive, lockedLive, recentLive)
                                        ) ?: stillSuggested ?: lockedLive ?: recentLive
                                        isCapturingRef.set(false)
                                        isProcessing = false
                                        onPhotoWithOcrCaptured(photoFile.absolutePath, finalSuggested)
                                    }
                                }

                                override fun onError(exception: ImageCaptureException) {
                                    isCapturingRef.set(false)
                                    isProcessing = false
                                    captureError = "Error al capturar foto: ${exception.message}"
                                }
                            }
                        )
                    },
                    enabled = !isProcessing,
                    modifier = Modifier.weight(1f)
                ) {
                    val btnLabel = when {
                        isProcessing -> "Procesando..."
                        liveConfirmed != null -> "Usar $liveConfirmed"
                        else -> "Capturar Foto"
                    }
                    Text(btnLabel)
                }
            }
        }
    }
}

private fun rotateBitmapIfNeeded(source: Bitmap, rotationDegrees: Int): Bitmap {
    if (rotationDegrees == 0) return source
    val matrix = Matrix().apply { postRotate(rotationDegrees.toFloat()) }
    val rotated = Bitmap.createBitmap(source, 0, 0, source.width, source.height, matrix, true)
    if (rotated !== source) {
        source.recycle()
    }
    return rotated
}

private fun createTempPhotoFile(context: Context): File {
    val dir = File(context.cacheDir, "evidencias").apply { mkdirs() }
    return File(dir, "medidor_${System.currentTimeMillis()}.jpg")
}
