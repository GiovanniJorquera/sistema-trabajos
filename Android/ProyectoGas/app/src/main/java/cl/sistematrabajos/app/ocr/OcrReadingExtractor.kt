package cl.sistematrabajos.app.ocr

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.core.graphics.createBitmap
import androidx.core.graphics.scale
import cl.sistematrabajos.app.media.ImageDecodeHelper
import cl.sistematrabajos.app.ui.detail.ScanBandNormalizedRect
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.TextRecognizer
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

data class CropBox(
    val left: Int,
    val top: Int,
    val width: Int,
    val height: Int
)

data class OcrElement(
    val text: String,
    val left: Int,
    val top: Int,
    val right: Int,
    val bottom: Int
) {
    val height: Int get() = (bottom - top).coerceAtLeast(0)
    val centerY: Float get() = (top + bottom) / 2f
}

/**
 * Mantiene una ventana deslizante de lecturas en vivo para confirmar por consenso multi-frame.
 */
class LiveOcrConsensusTracker(
    private val requiredMatches: Int = 2,
    private val windowSize: Int = 5,
    private val staleTimeoutMs: Long = 2500L
) {
    data class Snapshot(
        val latestCandidate: String?,
        val confirmedReading: String?,
        val matchCount: Int
    )

    private val recentReadings = ArrayDeque<String>()
    private var lastUpdateMs: Long = 0L
    private var currentConfirmed: String? = null

    @Synchronized
    fun record(reading: String?, nowMs: Long = System.currentTimeMillis()): Snapshot {
        if (lastUpdateMs > 0L && nowMs - lastUpdateMs > staleTimeoutMs) {
            recentReadings.clear()
            currentConfirmed = null
        }

        val clean = reading?.trim()?.takeIf { it.length >= 3 && it.all(Char::isDigit) }
            ?: return Snapshot(
                latestCandidate = recentReadings.lastOrNull(),
                confirmedReading = currentConfirmed,
                matchCount = currentConfirmed?.let { confirmed ->
                    recentReadings.count { it == confirmed }
                } ?: 0
            )

        lastUpdateMs = nowMs
        if (recentReadings.size >= windowSize) {
            recentReadings.removeFirst()
        }
        recentReadings.addLast(clean)

        val counts = recentReadings.groupingBy { it }.eachCount()
        val best = counts.entries
            .filter { it.value >= requiredMatches }
            .maxWithOrNull(
                compareBy<Map.Entry<String, Int>>(
                    { it.value },
                    { if (it.key.length in 4..7) 1 else 0 },
                    { it.key.length }
                )
            )

        if (best != null) {
            currentConfirmed = best.key
        }

        val confirmedCount = currentConfirmed?.let { conf ->
            recentReadings.count { it == conf }
        } ?: counts[clean] ?: 1

        return Snapshot(
            latestCandidate = clean,
            confirmedReading = currentConfirmed,
            matchCount = confirmedCount
        )
    }

    @Synchronized
    fun reset() {
        recentReadings.clear()
        lastUpdateMs = 0L
        currentConfirmed = null
    }
}

object OcrRoiCropper {
    /**
     * Calcula el rectángulo de recorte en píxeles de imagen (ya rotada por EXIF)
     * equivalente a una franja sobre un PreviewView con ScaleType.FILL_CENTER.
     */
    fun computeFillCenterCrop(
        imageWidth: Int,
        imageHeight: Int,
        viewWidth: Float,
        viewHeight: Float,
        band: ScanBandNormalizedRect,
        verticalPaddingFraction: Float = 0.06f,
        horizontalPaddingFraction: Float = 0.04f
    ): CropBox? = computeCrop(
        imageWidth = imageWidth,
        imageHeight = imageHeight,
        viewWidth = viewWidth,
        viewHeight = viewHeight,
        band = band,
        leftPaddingFraction = horizontalPaddingFraction,
        rightPaddingFraction = horizontalPaddingFraction,
        verticalPaddingFraction = verticalPaddingFraction
    )

    /**
     * Calcula el recorte exclusivo de la sub-zona de ENTEROS (sin invadir la zona roja de decimales).
     */
    fun computeIntegersCrop(
        imageWidth: Int,
        imageHeight: Int,
        viewWidth: Float,
        viewHeight: Float,
        band: ScanBandNormalizedRect
    ): CropBox? = computeCrop(
        imageWidth = imageWidth,
        imageHeight = imageHeight,
        viewWidth = viewWidth,
        viewHeight = viewHeight,
        band = band.integersZoneRect(),
        leftPaddingFraction = 0.03f,
        rightPaddingFraction = 0f,
        verticalPaddingFraction = 0.08f
    )

    private fun computeCrop(
        imageWidth: Int,
        imageHeight: Int,
        viewWidth: Float,
        viewHeight: Float,
        band: ScanBandNormalizedRect,
        leftPaddingFraction: Float,
        rightPaddingFraction: Float,
        verticalPaddingFraction: Float
    ): CropBox? {
        if (imageWidth <= 0 || imageHeight <= 0 || viewWidth <= 0f || viewHeight <= 0f) {
            return null
        }

        val scale = max(viewWidth / imageWidth.toFloat(), viewHeight / imageHeight.toFloat())
        val scaledW = imageWidth * scale
        val scaledH = imageHeight * scale
        val offsetX = (scaledW - viewWidth) / 2f
        val offsetY = (scaledH - viewHeight) / 2f

        val bandW = (band.right - band.left).coerceAtLeast(0.01f)
        val bandH = (band.bottom - band.top).coerceAtLeast(0.01f)

        val paddedLeftNorm = (band.left - bandW * leftPaddingFraction).coerceIn(0f, 1f)
        val paddedRightNorm = (band.right + bandW * rightPaddingFraction).coerceIn(0f, 1f)
        val paddedTopNorm = (band.top - bandH * verticalPaddingFraction).coerceIn(0f, 1f)
        val paddedBottomNorm = (band.bottom + bandH * verticalPaddingFraction).coerceIn(0f, 1f)

        val imgLeft = floor(((paddedLeftNorm * viewWidth) + offsetX) / scale).toInt()
            .coerceIn(0, imageWidth - 1)
        val imgTop = floor(((paddedTopNorm * viewHeight) + offsetY) / scale).toInt()
            .coerceIn(0, imageHeight - 1)
        val imgRight = ceil(((paddedRightNorm * viewWidth) + offsetX) / scale).toInt()
            .coerceIn(imgLeft + 1, imageWidth)
        val imgBottom = ceil(((paddedBottomNorm * viewHeight) + offsetY) / scale).toInt()
            .coerceIn(imgTop + 1, imageHeight)

        return CropBox(
            left = imgLeft,
            top = imgTop,
            width = (imgRight - imgLeft).coerceAtLeast(1),
            height = (imgBottom - imgTop).coerceAtLeast(1)
        )
    }
}

/**
 * Extrae dígitos enteros de consumo desde el texto reconocido por ML Kit (100% offline).
 */
object OcrReadingExtractor {

    private val decodeExecutor = Executors.newSingleThreadExecutor()

    private val DECIMAL_READING_REGEX = Regex("""(?<![A-Za-z0-9-])(\d{3,8})[.,]\d{1,3}(?![A-Za-z0-9-])""")
    private val PURE_DIGITS_REGEX = Regex("""(?<![A-Za-z0-9-])(\d{3,8})(?![A-Za-z0-9-])""")
    private val ANY_DIGITS_REGEX = Regex("""\d+""")
    private val SPACED_DIGITS_REGEX = Regex("""(?<=\d)[ \t]+(?=\d)""")
    private val SPACED_DECIMAL_REGEX = Regex("""(?<=\d)[ \t]*([.,])[ \t]*(?=\d)""")
    private val CONFUSABLE_CHUNK_REGEX = Regex("""(?<![A-Za-z0-9-])([0-9OoDdQqIil|!ZzSsGgBb]{3,8})(?![A-Za-z0-9-])""")

    fun createClient(): TextRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    /**
     * Extrae la secuencia más probable de dígitos enteros del Índice de Consumo,
     * tolerando espacios entre dígitos y caracteres ambiguos típicos de odómetros mecánicos.
     */
    fun extractIntegerReading(rawText: String): String? {
        if (rawText.isBlank()) return null

        val joined = rawText
            .replace(SPACED_DIGITS_REGEX, "")
            .replace(SPACED_DECIMAL_REGEX, "$1")

        val lineNormalized = joined.lines().joinToString("\n") { line ->
            normalizeOdometerLine(line)
        }

        DECIMAL_READING_REGEX.find(lineNormalized)?.groupValues?.getOrNull(1)?.let {
            return it
        }

        val pureCandidates = PURE_DIGITS_REGEX.findAll(lineNormalized)
            .map { it.groupValues[1] }
            .toList()
        if (pureCandidates.isNotEmpty()) {
            return pureCandidates.maxByOrNull { it.length }
        }

        return ANY_DIGITS_REGEX.findAll(lineNormalized)
            .map { it.value }
            .maxByOrNull { it.length }
    }

    /**
     * Usa las cajas detectadas por ML Kit para descartar etiquetas pequeñas ("m3", marcas)
     * y unir dígitos separados en la fila principal del odómetro.
     */
    fun extractFromElements(elements: List<OcrElement>, fallbackRawText: String): String? {
        val numericHeights = elements
            .filter { element -> element.height > 0 && element.text.any { it.isDigit() } }
            .map { it.height }

        val maxNumericHeight = numericHeights.maxOrNull()
        if (maxNumericHeight != null && maxNumericHeight > 0) {
            val minHeight = maxNumericHeight * 0.45f
            val mainElements = elements.filter { it.height >= minHeight }
            val anchor = mainElements
                .filter { el -> el.text.any { it.isDigit() } }
                .maxByOrNull { it.height }

            if (anchor != null) {
                val maxRowDelta = maxNumericHeight * 0.70f
                val rowText = mainElements
                    .filter { abs(it.centerY - anchor.centerY) <= maxRowDelta }
                    .sortedBy { it.left }
                    .joinToString(" ") { it.text }

                extractIntegerReading(rowText)?.let { return it }
            }
        }

        return extractIntegerReading(fallbackRawText)
    }

    /**
     * Selecciona el mejor candidato entre múltiples pasadas o lecturas por consenso y longitud.
     */
    fun selectBestCandidate(candidates: List<String?>): String? {
        val clean = candidates.mapNotNull { candidate ->
            candidate?.trim()?.takeIf { it.isNotEmpty() && it.all(Char::isDigit) }
        }
        if (clean.isEmpty()) return null

        val counts = clean.groupingBy { it }.eachCount()
        return counts.entries.maxWithOrNull(
            compareBy<Map.Entry<String, Int>>(
                { it.value },
                { if (it.key.length in 4..7) 1 else 0 },
                { it.key.length }
            )
        )?.key
    }

    private fun normalizeOdometerLine(line: String): String {
        val compact = line.trim().replace(Regex("""(?<=[0-9OoDdQqIil|!ZzSsGgBb])[ \t]+(?=[0-9OoDdQqIil|!ZzSsGgBb])"""), "")
        return CONFUSABLE_CHUNK_REGEX.replace(compact) { match ->
            val token = match.groupValues[1]
            val digitCount = token.count { it.isDigit() }
            if (digitCount * 2 >= token.length && digitCount >= 1) {
                mapConfusableChars(token)
            } else {
                token
            }
        }
    }

    private fun mapConfusableChars(token: String): String {
        val sb = StringBuilder(token.length)
        for (ch in token) {
            sb.append(
                when (ch) {
                    'O', 'o', 'D', 'Q' -> '0'
                    'I', 'i', 'l', '|', '!' -> '1'
                    'Z', 'z' -> '2'
                    'S', 's' -> '5'
                    'G' -> '6'
                    'B' -> '8'
                    else -> ch
                }
            )
        }
        return sb.toString()
    }

    internal fun buildOdometerVariants(source: Bitmap, fastLiveMode: Boolean = false): List<Bitmap> {
        val targetMinHeight = if (fastLiveMode) 260 else 320
        val scaled = if (source.height in 1 until targetMinHeight) {
            val factor = targetMinHeight.toFloat() / source.height.toFloat()
            val newW = (source.width * factor).roundToInt().coerceAtLeast(1)
            source.scale(newW, targetMinHeight, true)
        } else {
            source
        }

        val variants = if (fastLiveMode) {
            listOf(
                applyGrayscaleContrast(scaled, contrast = 1.60f, invert = true),
                applyGrayscaleContrast(scaled, contrast = 1.45f, invert = false)
            )
        } else {
            listOf(
                applyGrayscaleContrast(scaled, contrast = 1.25f, invert = false),
                applyGrayscaleContrast(scaled, contrast = 1.90f, invert = false),
                applyGrayscaleContrast(scaled, contrast = 1.60f, invert = true)
            )
        }

        if (scaled !== source) {
            scaled.recycle()
        }
        return variants
    }

    private fun applyGrayscaleContrast(source: Bitmap, contrast: Float, invert: Boolean): Bitmap {
        val output = createBitmap(source.width, source.height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(output)
        val matrix = ColorMatrix().apply { setSaturation(0f) }

        val scaleVal = if (invert) -contrast else contrast
        val translate = if (invert) {
            (0.5f * contrast + 0.5f) * 255f
        } else {
            (-0.5f * contrast + 0.5f) * 255f
        }

        val contrastMatrix = ColorMatrix(
            floatArrayOf(
                scaleVal, 0f, 0f, 0f, translate,
                0f, scaleVal, 0f, 0f, translate,
                0f, 0f, scaleVal, 0f, translate,
                0f, 0f, 0f, 1f, 0f
            )
        )
        matrix.postConcat(contrastMatrix)

        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(matrix)
        }
        canvas.drawBitmap(source, 0f, 0f, paint)
        return output
    }

    /**
     * Analiza un frame ya orientado en vertical proveniente de CameraX `ImageAnalysis`
     * sobre la sub-zona de ENTEROS usando un `TextRecognizer` reutilizable.
     */
    fun recognizeLiveFrame(
        recognizer: TextRecognizer,
        orientedFrame: Bitmap,
        viewWidth: Float,
        viewHeight: Float,
        scanBand: ScanBandNormalizedRect,
        onResult: (suggestedDigits: String?) -> Unit
    ) {
        val cropBox = OcrRoiCropper.computeIntegersCrop(
            imageWidth = orientedFrame.width,
            imageHeight = orientedFrame.height,
            viewWidth = viewWidth,
            viewHeight = viewHeight,
            band = scanBand
        )
        if (cropBox == null) {
            orientedFrame.recycle()
            onResult(null)
            return
        }

        val cropped = Bitmap.createBitmap(
            orientedFrame,
            cropBox.left,
            cropBox.top,
            cropBox.width,
            cropBox.height
        )
        if (cropped !== orientedFrame) {
            orientedFrame.recycle()
        }

        val variants = buildOdometerVariants(cropped, fastLiveMode = true)
        if (cropped !in variants) {
            cropped.recycle()
        }

        processVariantsWithRecognizer(
            recognizer = recognizer,
            closeRecognizerWhenDone = false,
            variants = variants
        ) { best, _ ->
            onResult(best)
        }
    }

    /**
     * Ejecuta ML Kit Text Recognition v2 (bundled) exclusivamente sobre la sub-zona de ENTEROS
     * cuando se entrega `scanBand`, probando 3 variantes de preprocesado y votando el resultado.
     */
    fun recognizeFromFile(
        context: Context,
        imageFile: File,
        viewWidth: Float = 0f,
        viewHeight: Float = 0f,
        scanBand: ScanBandNormalizedRect? = null,
        onResult: (suggestedDigits: String?, rawText: String?) -> Unit
    ) {
        val mainExecutor = ContextCompat.getMainExecutor(context)

        if (scanBand != null && viewWidth > 0f && viewHeight > 0f) {
            decodeExecutor.execute {
                val rotated = ImageDecodeHelper.decodeSampledRotatedBitmap(imageFile.absolutePath, 3840)
                val cropBox = rotated?.let {
                    OcrRoiCropper.computeIntegersCrop(
                        imageWidth = it.width,
                        imageHeight = it.height,
                        viewWidth = viewWidth,
                        viewHeight = viewHeight,
                        band = scanBand
                    )
                }
                if (rotated == null || cropBox == null) {
                    rotated?.recycle()
                    mainExecutor.execute { onResult(null, null) }
                    return@execute
                }

                val cropped = Bitmap.createBitmap(
                    rotated,
                    cropBox.left,
                    cropBox.top,
                    cropBox.width,
                    cropBox.height
                )
                if (cropped !== rotated) {
                    rotated.recycle()
                }
                val variants = buildOdometerVariants(cropped, fastLiveMode = false)
                if (cropped !in variants) {
                    cropped.recycle()
                }

                val recognizer = try {
                    createClient()
                } catch (_: Exception) {
                    variants.forEach { it.recycle() }
                    mainExecutor.execute { onResult(null, null) }
                    return@execute
                }

                processVariantsWithRecognizer(
                    recognizer = recognizer,
                    closeRecognizerWhenDone = true,
                    variants = variants
                ) { best, raw ->
                    mainExecutor.execute { onResult(best, raw) }
                }
            }
            return
        }

        recognizeFullFile(context, imageFile, onResult)
    }

    private fun processVariantsWithRecognizer(
        recognizer: TextRecognizer,
        closeRecognizerWhenDone: Boolean,
        variants: List<Bitmap>,
        onResult: (suggestedDigits: String?, rawText: String?) -> Unit
    ) {
        if (variants.isEmpty()) {
            if (closeRecognizerWhenDone) recognizer.close()
            onResult(null, null)
            return
        }

        val candidates = arrayOfNulls<String>(variants.size)
        val rawOutputs = arrayOfNulls<String>(variants.size)

        fun finishAll() {
            if (closeRecognizerWhenDone) {
                recognizer.close()
            }
            val best = selectBestCandidate(candidates.toList())
            val combinedRaw = rawOutputs.filterNotNull().joinToString("\n---\n").ifBlank { null }
            onResult(best, combinedRaw)
        }

        fun processNext(index: Int) {
            if (index >= variants.size) {
                finishAll()
                return
            }
            val bitmap = variants[index]
            try {
                val image = InputImage.fromBitmap(bitmap, 0)
                recognizer.process(image)
                    .addOnSuccessListener { visionText ->
                        rawOutputs[index] = visionText.text
                        candidates[index] = extractFromVisionText(visionText)
                    }
                    .addOnCompleteListener {
                        bitmap.recycle()
                        processNext(index + 1)
                    }
            } catch (_: Exception) {
                bitmap.recycle()
                processNext(index + 1)
            }
        }

        processNext(0)
    }

    private fun extractFromVisionText(visionText: Text): String? {
        val elements = visionText.textBlocks
            .flatMap { it.lines }
            .flatMap { it.elements }
            .mapNotNull { element ->
                val box = element.boundingBox ?: return@mapNotNull null
                OcrElement(
                    text = element.text,
                    left = box.left,
                    top = box.top,
                    right = box.right,
                    bottom = box.bottom
                )
            }
        return extractFromElements(elements, visionText.text)
    }

    private fun recognizeFullFile(
        context: Context,
        imageFile: File,
        onResult: (suggestedDigits: String?, rawText: String?) -> Unit
    ) {
        try {
            val image = InputImage.fromFilePath(context, Uri.fromFile(imageFile))
            val recognizer = createClient()
            recognizer.process(image)
                .addOnSuccessListener { visionText ->
                    val raw = visionText.text
                    onResult(extractFromVisionText(visionText), raw)
                }
                .addOnFailureListener {
                    onResult(null, null)
                }
                .addOnCompleteListener {
                    recognizer.close()
                }
        } catch (_: Exception) {
            onResult(null, null)
        }
    }
}
