package cl.sistematrabajos.app.location

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.SystemClock
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import com.google.android.gms.tasks.Task
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume

data class GpsCoordinates(
    val lat: Double,
    val lng: Double,
    val ageMs: Long = 0,
    val accuracyMeters: Float? = null,
    val stored: Boolean = false
)

enum class GpsFailure { PERMISSION, DISABLED, NO_RECENT_FIX }

sealed interface LocationCapture {
    data class Fix(val coordinates: GpsCoordinates) : LocationCapture
    data class Unavailable(val reason: GpsFailure) : LocationCapture
}

data class LocationPolicy(
    val timeoutMs: Long = 12_000,
    val maxFreshAgeMs: Long = 5_000,
    val maxStoredAgeMs: Long = 30_000,
    val maxAccuracyMeters: Float? = null
) {
    fun accepts(ageMs: Long, accuracyMeters: Float?, stored: Boolean): Boolean {
        val maxAge = if (stored) maxStoredAgeMs else maxFreshAgeMs
        return ageMs in 0..maxAge && (maxAccuracyMeters == null ||
            (accuracyMeters != null && accuracyMeters <= maxAccuracyMeters))
    }
}

interface LocationProvider {
    suspend fun capture(): LocationCapture
}

class FusedLocationProvider(
    private val context: Context,
    private val policy: LocationPolicy = LocationPolicy()
) : LocationProvider {
    private val client by lazy { LocationServices.getFusedLocationProviderClient(context) }

    @SuppressLint("MissingPermission")
    override suspend fun capture(): LocationCapture {
        val fine = granted(Manifest.permission.ACCESS_FINE_LOCATION)
        if (!fine && !granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            return LocationCapture.Unavailable(GpsFailure.PERMISSION)
        }
        val manager = context.getSystemService(LocationManager::class.java)
        if (manager == null || !LocationManagerCompat.isLocationEnabled(manager)) {
            return LocationCapture.Unavailable(GpsFailure.DISABLED)
        }
        val priority = if (fine) Priority.PRIORITY_HIGH_ACCURACY else Priority.PRIORITY_BALANCED_POWER_ACCURACY
        val request = CurrentLocationRequest.Builder().setPriority(priority)
            .setMaxUpdateAgeMillis(0).setDurationMillis(policy.timeoutMs).build()
        return try {
            val current = withTimeoutOrNull(policy.timeoutMs) {
                val cancellation = CancellationTokenSource()
                client.getCurrentLocation(request, cancellation.token).locationOrNull { cancellation.cancel() }
            }?.coordinates(stored = false)
            val fix = current ?: withTimeoutOrNull(1_000) { client.lastLocation.locationOrNull() }
                ?.coordinates(stored = true)
            fix?.let { LocationCapture.Fix(it) } ?: LocationCapture.Unavailable(GpsFailure.NO_RECENT_FIX)
        } catch (_: SecurityException) {
            LocationCapture.Unavailable(GpsFailure.PERMISSION)
        }
    }

    private fun granted(permission: String): Boolean =
        ContextCompat.checkSelfPermission(context, permission) == PackageManager.PERMISSION_GRANTED

    private fun Location.coordinates(stored: Boolean): GpsCoordinates? {
        val elapsedNs = SystemClock.elapsedRealtimeNanos() - elapsedRealtimeNanos
        if (elapsedRealtimeNanos <= 0 || elapsedNs < 0) return null
        val ageMs = elapsedNs / 1_000_000
        val accuracyMeters = accuracy.takeIf { hasAccuracy() && it.isFinite() && it >= 0 }
        if (!policy.accepts(ageMs, accuracyMeters, stored)) return null
        return GpsCoordinates(latitude, longitude, ageMs, accuracyMeters, stored)
    }

    private suspend fun Task<Location>.locationOrNull(onCancel: () -> Unit = {}): Location? =
        suspendCancellableCoroutine { continuation ->
            continuation.invokeOnCancellation { onCancel() }
            addOnCompleteListener { task ->
                if (continuation.isActive) continuation.resume(if (task.isSuccessful) task.result else null)
            }
        }
}
