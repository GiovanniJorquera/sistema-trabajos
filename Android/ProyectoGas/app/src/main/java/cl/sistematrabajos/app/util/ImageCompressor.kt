package cl.sistematrabajos.app.util

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import kotlin.math.max

object ImageCompressor {

    private const val MAX_DIMENSION = 1280
    private const val TARGET_MAX_BYTES = 500 * 1024 // 500 KB

    /**
     * Comprime una imagen desde un Uri o File a un archivo temporal JPEG optimizado (~300-500 KB).
     */
    suspend fun comprimirImagen(context: Context, imageUri: Uri, prefix: String = "evidencia"): File = withContext(Dispatchers.IO) {
        val inputStream: InputStream? = context.contentResolver.openInputStream(imageUri)
        val originalBitmap = BitmapFactory.decodeStream(inputStream)
        inputStream?.close()

        requireNotNull(originalBitmap) { "No se pudo decodificar la imagen seleccionada" }

        // Escalar manteniendo proporción
        val width = originalBitmap.width
        val height = originalBitmap.height
        val scale = if (max(width, height) > MAX_DIMENSION) {
            MAX_DIMENSION.toFloat() / max(width, height)
        } else {
            1.0f
        }

        val scaledBitmap = if (scale < 1.0f) {
            Bitmap.createScaledBitmap(
                originalBitmap,
                (width * scale).toInt(),
                (height * scale).toInt(),
                true
            )
        } else {
            originalBitmap
        }

        // Ajustar calidad progresiva para quedar dentro de ~300-500 KB
        var quality = 85
        var stream = ByteArrayOutputStream()
        scaledBitmap.compress(Bitmap.CompressFormat.JPEG, quality, stream)

        while (stream.size() > TARGET_MAX_BYTES && quality > 40) {
            stream.reset()
            quality -= 10
            scaledBitmap.compress(Bitmap.CompressFormat.JPEG, quality, stream)
        }

        val cacheDir = File(context.cacheDir, "evidencias_optimizadas").apply {
            if (!exists()) mkdirs()
        }
        val outputFile = File(cacheDir, "${prefix}_${System.currentTimeMillis()}.jpg")

        FileOutputStream(outputFile).use { fos ->
            fos.write(stream.toByteArray())
            fos.flush()
        }

        stream.close()
        outputFile
    }
}
