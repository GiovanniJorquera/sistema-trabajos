package cl.sistematrabajos.app.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
import java.util.UUID
import kotlin.math.max
import kotlin.math.roundToInt

interface PhotoCompressor {
    suspend fun compressToJpeg(
        sourcePath: String,
        maxDimensionPx: Int = 1280,
        quality: Int = 80
    ): String
}

class AndroidPhotoCompressor(private val context: Context) : PhotoCompressor {

    override suspend fun compressToJpeg(
        sourcePath: String,
        maxDimensionPx: Int,
        quality: Int
    ): String = withContext(Dispatchers.IO) {
        val sourceFile = File(sourcePath)
        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(sourceFile.absolutePath, boundsOpts)

        val inSample = calculateInSampleSize(boundsOpts.outWidth, boundsOpts.outHeight, maxDimensionPx)
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = inSample }
        val decoded = BitmapFactory.decodeFile(sourceFile.absolutePath, decodeOpts)
            ?: throw IllegalStateException("No se pudo decodificar la fotografía en $sourcePath")

        val scaled = scaleIfNeeded(decoded, maxDimensionPx)
        val outDir = File(context.filesDir, "cierres_pendientes").apply { mkdirs() }
        val outFile = File(outDir, "cierre_${UUID.randomUUID()}.jpg")

        FileOutputStream(outFile).use { fos ->
            scaled.compress(Bitmap.CompressFormat.JPEG, quality, fos)
        }

        if (scaled !== decoded) {
            scaled.recycle()
        }
        decoded.recycle()

        if (sourceFile.absolutePath.startsWith(context.cacheDir.absolutePath)) {
            sourceFile.delete()
        }

        outFile.absolutePath
    }

    private fun calculateInSampleSize(width: Int, height: Int, maxDim: Int): Int {
        var inSampleSize = 1
        val largest = max(width, height)
        if (largest > maxDim) {
            while (largest / inSampleSize > maxDim * 2) {
                inSampleSize *= 2
            }
        }
        return inSampleSize
    }

    private fun scaleIfNeeded(bitmap: Bitmap, maxDim: Int): Bitmap {
        val largest = max(bitmap.width, bitmap.height)
        if (largest <= maxDim || largest <= 0) return bitmap
        val ratio = maxDim.toFloat() / largest.toFloat()
        val targetW = (bitmap.width * ratio).roundToInt().coerceAtLeast(1)
        val targetH = (bitmap.height * ratio).roundToInt().coerceAtLeast(1)
        return Bitmap.createScaledBitmap(bitmap, targetW, targetH, true)
    }
}
