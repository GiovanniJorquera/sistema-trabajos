package cl.sistematrabajos.app.util

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object CameraUtils {

    /**
     * Crea un archivo temporal en cache y retorna su URI segura mediante FileProvider
     * para ser utilizada en el contrato TakePicture() de la cámara.
     */
    fun crearUriTemporalCaptura(context: Context): Pair<Uri, File> {
        val timeStamp = SimpleDateFormat("yyyyMMdd_HHmmss", Locale.getDefault()).format(Date())
        val cacheDir = File(context.cacheDir, "camera_capturas").apply {
            if (!exists()) mkdirs()
        }
        val file = File(cacheDir, "CAPTURA_${timeStamp}.jpg")
        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        return Pair(uri, file)
    }
}
