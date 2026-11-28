package cl.sistematrabajos.app.ocr

import android.content.Context
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import java.io.File

/**
 * Extrae dígitos enteros de consumo desde el texto reconocido por ML Kit (100% offline).
 */
object OcrReadingExtractor {

    private val DECIMAL_READING_REGEX = Regex("""(?<![A-Za-z0-9-])(\d{3,8})[.,]\d{1,3}(?![A-Za-z0-9-])""")
    private val PURE_DIGITS_REGEX = Regex("""(?<![A-Za-z0-9-])(\d{3,8})(?![A-Za-z0-9-])""")
    private val ANY_DIGITS_REGEX = Regex("""\d+""")

    /**
     * Extrae la secuencia más probable de dígitos enteros del Índice de Consumo.
     */
    fun extractIntegerReading(rawText: String): String? {
        if (rawText.isBlank()) return null

        DECIMAL_READING_REGEX.find(rawText)?.groupValues?.getOrNull(1)?.let {
            return it
        }

        val pureCandidates = PURE_DIGITS_REGEX.findAll(rawText)
            .map { it.groupValues[1] }
            .toList()
        if (pureCandidates.isNotEmpty()) {
            return pureCandidates.maxByOrNull { it.length }
        }

        return ANY_DIGITS_REGEX.findAll(rawText)
            .map { it.value }
            .maxByOrNull { it.length }
    }

    /**
     * Ejecuta ML Kit Text Recognition v2 (bundled) sobre una imagen capturada localmente.
     */
    fun recognizeFromFile(
        context: Context,
        imageFile: File,
        onResult: (suggestedDigits: String?, rawText: String?) -> Unit
    ) {
        try {
            val image = InputImage.fromFilePath(context, Uri.fromFile(imageFile))
            val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
            recognizer.process(image)
                .addOnSuccessListener { visionText ->
                    val raw = visionText.text
                    onResult(extractIntegerReading(raw), raw)
                }
                .addOnFailureListener {
                    onResult(null, null)
                }
        } catch (_: Exception) {
            onResult(null, null)
        }
    }
}
