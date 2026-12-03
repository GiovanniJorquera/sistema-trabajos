package cl.sistematrabajos.app.media

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import androidx.core.graphics.scale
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

object ImageDecodeHelper {

    fun decodeSampledRotatedBitmap(sourcePath: String, maxDimensionPx: Int): Bitmap? {
        val sourceFile = File(sourcePath)
        if (!sourceFile.exists()) return null

        val boundsOpts = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(sourceFile.absolutePath, boundsOpts)
        if (boundsOpts.outWidth <= 0 || boundsOpts.outHeight <= 0) return null

        val inSample = calculateInSampleSize(boundsOpts.outWidth, boundsOpts.outHeight, maxDimensionPx)
        val decodeOpts = BitmapFactory.Options().apply { inSampleSize = inSample }
        val decoded = BitmapFactory.decodeFile(sourceFile.absolutePath, decodeOpts) ?: return null

        val rotated = applyExifOrientation(decoded, sourceFile.absolutePath)
        if (rotated !== decoded) {
            decoded.recycle()
        }

        val scaled = scaleIfNeeded(rotated, maxDimensionPx)
        if (scaled !== rotated) {
            rotated.recycle()
        }
        return scaled
    }

    private fun applyExifOrientation(bitmap: Bitmap, path: String): Bitmap {
        val orientation = try {
            ExifInterface(path).getAttributeInt(
                ExifInterface.TAG_ORIENTATION,
                ExifInterface.ORIENTATION_NORMAL
            )
        } catch (_: Exception) {
            ExifInterface.ORIENTATION_NORMAL
        }

        val matrix = Matrix()
        when (orientation) {
            ExifInterface.ORIENTATION_ROTATE_90 -> matrix.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> matrix.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> matrix.postRotate(270f)
            ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> matrix.preScale(-1f, 1f)
            ExifInterface.ORIENTATION_FLIP_VERTICAL -> matrix.preScale(1f, -1f)
            ExifInterface.ORIENTATION_TRANSPOSE -> {
                matrix.postRotate(90f)
                matrix.preScale(-1f, 1f)
            }
            ExifInterface.ORIENTATION_TRANSVERSE -> {
                matrix.postRotate(270f)
                matrix.preScale(-1f, 1f)
            }
            else -> return bitmap
        }

        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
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
        return bitmap.scale(targetW, targetH, true)
    }
}

class AndroidPhotoCompressor(private val context: Context) : PhotoCompressor {

    override suspend fun compressToJpeg(
        sourcePath: String,
        maxDimensionPx: Int,
        quality: Int
    ): String = withContext(Dispatchers.IO) {
        val prepared = ImageDecodeHelper.decodeSampledRotatedBitmap(sourcePath, maxDimensionPx)
            ?: throw IllegalStateException("No se pudo decodificar la fotografía")

        val outDir = File(context.filesDir, "cierres_pendientes").apply { mkdirs() }
        val outFile = File(outDir, "cierre_${UUID.randomUUID()}.jpg")

        try {
            FileOutputStream(outFile).use { fos ->
                check(prepared.compress(Bitmap.CompressFormat.JPEG, quality, fos)) {
                    "No se pudo guardar la evidencia"
                }
                fos.fd.sync()
            }
        } catch (e: Exception) {
            outFile.delete() // Sólo se retira el archivo incompleto recién creado.
            throw e
        } finally {
            prepared.recycle()
        }

        outFile.absolutePath
    }
}
