package cl.sistematrabajos.app.util

import android.content.Context
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

data class OcrExtractionResult(
    val posiblesLecturas: List<String> = emptyList(),
    val posiblesSellos: List<String> = emptyList(),
    val textoCompleto: String = ""
)

object MeterOcrExtractor {

    // Cliente ML Kit Text Recognition v2 Bundled (100% Offline)
    private val recognizer by lazy {
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    }

    // Heurísticas de regex para medidores de gas y sellos de seguridad
    // 1. Odómetros / Lecturas típicas: 5 a 8 dígitos numéricos continuos
    private val meterRegex = Regex("""\b\d{5,8}\b""")

    // 2. Sellos y precintos: Prefijo alfanumérico (ej: S-123456, G78901, P-00123) o dígitos de seguridad
    private val sealRegex = Regex("""\b([A-Za-z]{1,2}-?\d{4,8})\b""")

    /**
     * Analiza offline la imagen referenciada por imageUri y extrae candidatos numéricos
     * para lectura de medidor y número de sello/marchamo.
     */
    suspend fun extraerDatosDesdeImagen(context: Context, imageUri: Uri): OcrExtractionResult = withContext(Dispatchers.IO) {
        val inputImage = try {
            InputImage.fromFilePath(context, imageUri)
        } catch (e: Exception) {
            return@withContext OcrExtractionResult()
        }

        val visionText = suspendCancellableCoroutine<Text?> { cont ->
            recognizer.process(inputImage)
                .addOnSuccessListener { text ->
                    if (cont.isActive) cont.resume(text)
                }
                .addOnFailureListener {
                    if (cont.isActive) cont.resume(null)
                }
        } ?: return@withContext OcrExtractionResult()

        val textoCompleto = visionText.text
        val lecturasDetectadas = mutableSetOf<String>()
        val sellosDetectados = mutableSetOf<String>()

        for (block in visionText.textBlocks) {
            for (line in block.lines) {
                val lineaLimpia = line.text.trim()

                // Buscar coincidencias de sellos alfanuméricos
                sealRegex.findAll(lineaLimpia).forEach { match ->
                    sellosDetectados.add(match.value.uppercase())
                }

                // Buscar lecturas numéricas de medidor
                meterRegex.findAll(lineaLimpia).forEach { match ->
                    lecturasDetectadas.add(match.value)
                }
            }
        }

        OcrExtractionResult(
            posiblesLecturas = lecturasDetectadas.toList(),
            posiblesSellos = sellosDetectados.toList(),
            textoCompleto = textoCompleto
        )
    }
}
