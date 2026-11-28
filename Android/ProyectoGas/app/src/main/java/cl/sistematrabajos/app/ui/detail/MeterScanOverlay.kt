package cl.sistematrabajos.app.ui.detail

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.tooling.preview.Preview
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import kotlin.math.roundToInt

/**
 * Proporciones normalizadas (0f..1f) de la franja de lectura respecto al visor completo.
 */
data class ScanBandNormalizedRect(
    val left: Float,
    val top: Float,
    val right: Float,
    val bottom: Float,
    val integersSplitFraction: Float = 1f
) {
    /**
     * Sub-rectángulo correspondiente únicamente a la zona de ENTEROS (izquierda).
     */
    fun integersZoneRect(): ScanBandNormalizedRect {
        val split = integersSplitFraction.coerceIn(0.1f, 1f)
        return copy(
            right = left + (right - left) * split,
            integersSplitFraction = 1f
        )
    }

    /**
     * Centro normalizado (x, y) dentro de la sub-zona de ENTEROS para dirigir el AF/AE.
     */
    fun integersCenterNormalized(): Pair<Float, Float> {
        val zone = integersZoneRect()
        return ((zone.left + zone.right) / 2f) to ((zone.top + zone.bottom) / 2f)
    }
}

object MeterScanBandDefaults {
    const val WIDTH_FRACTION = 0.88f
    val BAND_HEIGHT = 84.dp
    const val VERTICAL_CENTER_FRACTION = 0.42f
    const val INTEGERS_SPLIT_FRACTION = 0.64f
}

/**
 * Superposición tipo visor con franja horizontal transparente dividida en sub-zonas
 * (Enteros a la izquierda y Decimales en rojo a la derecha), más controles de zoom y linterna.
 */
@Composable
fun MeterScanOverlay(
    modifier: Modifier = Modifier,
    isProcessing: Boolean = false,
    hasFlashUnit: Boolean = true,
    torchEnabled: Boolean = false,
    onToggleTorch: () -> Unit = {},
    zoomRatio: Float = 1f,
    maxZoomRatio: Float = 2f,
    onCycleZoom: () -> Unit = {},
    focusPoint: Offset? = null,
    liveCandidate: String? = null,
    liveConfirmed: String? = null,
    onBandBoundsChanged: (viewWidthPx: Float, viewHeightPx: Float, band: ScanBandNormalizedRect) -> Unit = { _, _, _ -> }
) {
    val density = LocalDensity.current

    BoxWithConstraints(modifier = modifier.fillMaxSize()) {
        val viewWidthPx = with(density) { maxWidth.toPx() }
        val viewHeightPx = with(density) { maxHeight.toPx() }
        val bandWidthPx = viewWidthPx * MeterScanBandDefaults.WIDTH_FRACTION
        val bandHeightPx = with(density) { MeterScanBandDefaults.BAND_HEIGHT.toPx() }
            .coerceAtMost(viewHeightPx * 0.35f)

        val leftPx = (viewWidthPx - bandWidthPx) / 2f
        val topPx = (viewHeightPx * MeterScanBandDefaults.VERTICAL_CENTER_FRACTION) - (bandHeightPx / 2f)
        val splitX = leftPx + bandWidthPx * MeterScanBandDefaults.INTEGERS_SPLIT_FRACTION

        LaunchedEffect(viewWidthPx, viewHeightPx, leftPx, topPx, bandWidthPx, bandHeightPx) {
            if (viewWidthPx > 0f && viewHeightPx > 0f) {
                onBandBoundsChanged(
                    viewWidthPx,
                    viewHeightPx,
                    ScanBandNormalizedRect(
                        left = (leftPx / viewWidthPx).coerceIn(0f, 1f),
                        top = (topPx / viewHeightPx).coerceIn(0f, 1f),
                        right = ((leftPx + bandWidthPx) / viewWidthPx).coerceIn(0f, 1f),
                        bottom = ((topPx + bandHeightPx) / viewHeightPx).coerceIn(0f, 1f),
                        integersSplitFraction = MeterScanBandDefaults.INTEGERS_SPLIT_FRACTION
                    )
                )
            }
        }

        val integersAccent = if (isProcessing) Color(0xFFFFC107) else Color(0xFF4ADE80)
        val decimalsRed = Color(0xFFEF4444)

        // Capa oscura con ventana recortada y sub-zonas de enteros / decimales rojos
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
        ) {
            drawRect(color = Color.Black.copy(alpha = 0.62f))

            val cornerRadiusPx = 14.dp.toPx()
            drawRoundRect(
                color = Color.Transparent,
                topLeft = Offset(leftPx, topPx),
                size = Size(bandWidthPx, bandHeightPx),
                cornerRadius = CornerRadius(cornerRadiusPx, cornerRadiusPx),
                blendMode = BlendMode.Clear
            )

            // Tinte rojo translúcido en la sub-zona derecha (decimales)
            val decimalZoneWidth = (leftPx + bandWidthPx) - splitX
            drawRoundRect(
                color = decimalsRed.copy(alpha = 0.18f),
                topLeft = Offset(splitX, topPx),
                size = Size(decimalZoneWidth, bandHeightPx),
                cornerRadius = CornerRadius(cornerRadiusPx, cornerRadiusPx)
            )

            // Borde general de la franja
            drawRoundRect(
                color = Color.White.copy(alpha = 0.45f),
                topLeft = Offset(leftPx, topPx),
                size = Size(bandWidthPx, bandHeightPx),
                cornerRadius = CornerRadius(cornerRadiusPx, cornerRadiusPx),
                style = Stroke(width = 1.5.dp.toPx())
            )

            // Marco interno sutil para sub-zona de decimales en rojo
            val inset = 4.dp.toPx()
            drawRoundRect(
                color = decimalsRed.copy(alpha = 0.85f),
                topLeft = Offset(splitX + inset / 2f, topPx + inset),
                size = Size((decimalZoneWidth - inset * 1.5f).coerceAtLeast(1f), (bandHeightPx - inset * 2f).coerceAtLeast(1f)),
                cornerRadius = CornerRadius(10.dp.toPx(), 10.dp.toPx()),
                style = Stroke(width = 1.5.dp.toPx())
            )

            // Línea vertical divisoria entre enteros y decimales
            drawLine(
                color = Color.White.copy(alpha = 0.85f),
                start = Offset(splitX, topPx + 6.dp.toPx()),
                end = Offset(splitX, topPx + bandHeightPx - 6.dp.toPx()),
                strokeWidth = 2.dp.toPx(),
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f), 0f)
            )

            // Línea guía horizontal en zona de enteros
            val centerY = topPx + bandHeightPx / 2f
            drawLine(
                color = integersAccent.copy(alpha = 0.38f),
                start = Offset(leftPx + 14.dp.toPx(), centerY),
                end = Offset(splitX - 10.dp.toPx(), centerY),
                strokeWidth = 1.5.dp.toPx()
            )

            // Esquinas tipo escáner (izquierda en verde/ámbar, derecha en rojo)
            val bracketLen = 20.dp.toPx()
            val strokeW = 3.5.dp.toPx()
            val r = Rect(leftPx, topPx, leftPx + bandWidthPx, topPx + bandHeightPx)

            // Superior izquierda (Enteros)
            drawLine(integersAccent, Offset(r.left, r.top + bracketLen), Offset(r.left, r.top), strokeW, StrokeCap.Round)
            drawLine(integersAccent, Offset(r.left, r.top), Offset(r.left + bracketLen, r.top), strokeW, StrokeCap.Round)
            // Inferior izquierda (Enteros)
            drawLine(integersAccent, Offset(r.left, r.bottom - bracketLen), Offset(r.left, r.bottom), strokeW, StrokeCap.Round)
            drawLine(integersAccent, Offset(r.left, r.bottom), Offset(r.left + bracketLen, r.bottom), strokeW, StrokeCap.Round)

            // Superior derecha (Decimales rojo)
            drawLine(decimalsRed, Offset(r.right - bracketLen, r.top), Offset(r.right, r.top), strokeW, StrokeCap.Round)
            drawLine(decimalsRed, Offset(r.right, r.top), Offset(r.right, r.top + bracketLen), strokeW, StrokeCap.Round)
            // Inferior derecha (Decimales rojo)
            drawLine(decimalsRed, Offset(r.right - bracketLen, r.bottom), Offset(r.right, r.bottom), strokeW, StrokeCap.Round)
            drawLine(decimalsRed, Offset(r.right, r.bottom), Offset(r.right, r.bottom - bracketLen), strokeW, StrokeCap.Round)

            // Indicador visual de enfoque al tocar
            focusPoint?.let { point ->
                drawCircle(
                    color = integersAccent.copy(alpha = 0.92f),
                    radius = 24.dp.toPx(),
                    center = point,
                    style = Stroke(width = 2.dp.toPx())
                )
            }
        }

        // Botón de zoom rápido arriba a la izquierda
        if (maxZoomRatio > 1.05f) {
            val isZoomed = zoomRatio > 1.05f
            Surface(
                onClick = onCycleZoom,
                enabled = !isProcessing,
                color = if (isZoomed) Color(0xFF4ADE80) else Color.Black.copy(alpha = 0.65f),
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .safeDrawingPadding()
                    .padding(top = 12.dp, start = 16.dp)
            ) {
                Text(
                    text = String.format(Locale.US, "Zoom: %.1fx", zoomRatio),
                    color = if (isZoomed) Color(0xFF111827) else Color.White,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
                )
            }
        }

        // Botón de linterna arriba a la derecha
        if (hasFlashUnit) {
            Surface(
                onClick = onToggleTorch,
                enabled = !isProcessing,
                color = if (torchEnabled) Color(0xFFFACC15) else Color.Black.copy(alpha = 0.65f),
                shape = RoundedCornerShape(999.dp),
                modifier = Modifier
                    .align(Alignment.TopEnd)
                    .safeDrawingPadding()
                    .padding(top = 12.dp, end = 16.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(10.dp)
                            .background(
                                color = if (torchEnabled) Color(0xFF111827) else Color(0xFF9CA3AF),
                                shape = CircleShape
                            )
                    )
                    Text(
                        text = if (torchEnabled) "Linterna: ON" else "Linterna: OFF",
                        color = if (torchEnabled) Color(0xFF111827) else Color.White,
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }

        // Etiqueta superior sobre la franja (muestra lectura en vivo por consenso)
        val statusBgColor = when {
            isProcessing -> Color.Black.copy(alpha = 0.78f)
            liveConfirmed != null -> Color(0xFF14532D).copy(alpha = 0.94f)
            liveCandidate != null -> Color(0xFF78350F).copy(alpha = 0.92f)
            else -> Color.Black.copy(alpha = 0.74f)
        }
        val statusTextColor = when {
            liveConfirmed != null -> Color(0xFFDCFCE7)
            liveCandidate != null -> Color(0xFFFEF3C7)
            else -> Color.White
        }
        val statusText = when {
            isProcessing -> "Procesando captura final..."
            liveConfirmed != null -> "Lectura detectada: $liveConfirmed"
            liveCandidate != null -> "Leyendo: $liveCandidate..."
            else -> "Alinea los números de consumo aquí"
        }

        Surface(
            color = statusBgColor,
            shape = RoundedCornerShape(999.dp),
            modifier = Modifier
                .align(Alignment.TopCenter)
                .offset {
                    IntOffset(
                        x = 0,
                        y = (topPx - 44.dp.toPx()).roundToInt().coerceAtLeast(16)
                    )
                }
        ) {
            Text(
                text = statusText,
                color = statusTextColor,
                fontWeight = if (liveConfirmed != null) FontWeight.Bold else FontWeight.Medium,
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)
            )
        }

        // Etiquetas de sub-zonas alineadas al borde inferior de la franja
        Row(
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth(MeterScanBandDefaults.WIDTH_FRACTION)
                .offset {
                    IntOffset(
                        x = 0,
                        y = (topPx + bandHeightPx + 8.dp.toPx()).roundToInt()
                    )
                },
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier.weight(MeterScanBandDefaults.INTEGERS_SPLIT_FRACTION),
                contentAlignment = Alignment.Center
            ) {
                Surface(
                    color = Color(0xFF14532D).copy(alpha = 0.9f),
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(
                        text = "ENTEROS (m³)",
                        color = Color(0xFFBBF7D0),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
            Box(
                modifier = Modifier.weight(1f - MeterScanBandDefaults.INTEGERS_SPLIT_FRACTION),
                contentAlignment = Alignment.Center
            ) {
                Surface(
                    color = Color(0xFF991B1B).copy(alpha = 0.92f),
                    shape = RoundedCornerShape(6.dp)
                ) {
                    Text(
                        text = "DECIMALES",
                        color = Color(0xFFFECACA),
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                    )
                }
            }
        }

        // Pista inferior debajo de las etiquetas de sub-zona
        Text(
            text = "Toca la pantalla para enfocar · Solo se leerán los dígitos de Enteros.",
            color = Color.White.copy(alpha = 0.9f),
            style = MaterialTheme.typography.bodySmall,
            textAlign = TextAlign.Center,
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth(0.86f)
                .offset {
                    IntOffset(
                        x = 0,
                        y = (topPx + bandHeightPx + 40.dp.toPx()).roundToInt()
                    )
                }
        )
    }
}

@Preview(
    name = "Prototipo Franja Enteros/Decimales + Linterna",
    showBackground = true,
    widthDp = 390,
    heightDp = 844
)
@Composable
fun MeterScanOverlayPrototypePreview() {
    MaterialTheme {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xFF2B323A))
        ) {
            // Simulación visual de un medidor de gas detrás de la cámara
            Column(
                modifier = Modifier
                    .align(Alignment.Center)
                    .offset(y = (-64).dp)
                    .width(326.dp)
                    .background(Color(0xFFCFD6DC), RoundedCornerShape(16.dp))
                    .border(2.dp, Color(0xFF6B7280), RoundedCornerShape(16.dp))
                    .padding(horizontal = 12.dp, vertical = 14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "MEDIDOR GAS G4",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color(0xFF374151)
                )
                // Odómetro alineado con sub-zona Enteros (izq) y Decimales rojo (der)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF111827), RoundedCornerShape(6.dp))
                        .padding(horizontal = 8.dp, vertical = 8.dp),
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    listOf("0", "1", "4", "8", "2").forEach { digit ->
                        Box(
                            modifier = Modifier
                                .background(Color(0xFF1F2937), RoundedCornerShape(3.dp))
                                .padding(horizontal = 6.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = digit,
                                color = Color.White,
                                fontSize = 21.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                    Text(",", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    listOf("3", "5", "0").forEach { dec ->
                        Box(
                            modifier = Modifier
                                .background(Color(0xFF991B1B), RoundedCornerShape(3.dp))
                                .padding(horizontal = 5.dp, vertical = 2.dp)
                        ) {
                            Text(
                                text = dec,
                                color = Color.White,
                                fontSize = 20.sp,
                                fontWeight = FontWeight.Bold,
                                fontFamily = FontFamily.Monospace
                            )
                        }
                    }
                    Spacer(Modifier.width(2.dp))
                    Text("m³", color = Color(0xFFD1D5DB), fontSize = 11.sp)
                }

                // Número de serie abajo (queda oscurecido fuera de la franja)
                Text(
                    text = "N° SERIE: SN-77889944",
                    fontSize = 12.sp,
                    fontFamily = FontFamily.Monospace,
                    color = Color(0xFF4B5563)
                )
            }

            // Franja guía con sub-zonas + botón de linterna
            MeterScanOverlay(
                isProcessing = false,
                hasFlashUnit = true,
                torchEnabled = true
            )

            // Controles inferiores tal como se ven en pantalla
            Row(
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .fillMaxWidth()
                    .padding(16.dp)
                    .padding(bottom = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                OutlinedButton(
                    onClick = {},
                    colors = ButtonDefaults.outlinedButtonColors(
                        containerColor = Color.Black.copy(alpha = 0.45f),
                        contentColor = Color.White
                    ),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Cancelar")
                }
                Button(
                    onClick = {},
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Capturar Foto")
                }
            }
        }
    }
}
