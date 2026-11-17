package cl.sistematrabajos.app.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.widget.Toast
import java.net.URLEncoder

object NavigationHelper {

    /**
     * Lanza un Intent del sistema hacia la app de mapas preferida (Google Maps, Waze, etc.)
     * priorizando coordenadas geográficas exactas si existen, o la dirección textual codificada.
     */
    fun abrirNavegacion(
        context: Context,
        direccion: String?,
        localidad: String?,
        lat: Double? = null,
        lng: Double? = null
    ) {
        val query = when {
            lat != null && lng != null && lat != 0.0 && lng != 0.0 -> "$lat,$lng"
            !direccion.isNullOrBlank() -> {
                val dirCompleta = if (!localidad.isNullOrBlank()) "$direccion, $localidad, Chile" else "$direccion, Chile"
                URLEncoder.encode(dirCompleta, "UTF-8")
            }
            else -> null
        }

        if (query.isNullOrBlank()) {
            Toast.makeText(context, "No hay dirección ni coordenadas disponibles para navegar", Toast.LENGTH_SHORT).show()
            return
        }

        val geoUri = if (lat != null && lng != null && lat != 0.0 && lng != 0.0) {
            Uri.parse("geo:$lat,$lng?q=$lat,$lng")
        } else {
            Uri.parse("geo:0,0?q=$query")
        }

        val mapIntent = Intent(Intent.ACTION_VIEW, geoUri).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }

        try {
            context.startActivity(mapIntent)
        } catch (_: Exception) {
            // Fallback a URL web estándar si no hay app nativa de mapas registrada
            try {
                val webUri = if (lat != null && lng != null && lat != 0.0 && lng != 0.0) {
                    Uri.parse("https://www.google.com/maps/search/?api=1&query=$lat,$lng")
                } else {
                    Uri.parse("https://www.google.com/maps/search/?api=1&query=$query")
                }
                val browserIntent = Intent(Intent.ACTION_VIEW, webUri).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                context.startActivity(browserIntent)
            } catch (_: Exception) {
                Toast.makeText(context, "No se encontró una aplicación de mapas disponible en el dispositivo", Toast.LENGTH_SHORT).show()
            }
        }
    }
}
