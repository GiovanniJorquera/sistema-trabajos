package cl.sistematrabajos.app.ocr

import cl.sistematrabajos.app.ui.detail.ScanBandNormalizedRect
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class OcrReadingExtractorTest {

    @Test
    fun `extrae digitos enteros de lectura simple`() {
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("04521"))
    }

    @Test
    fun `extrae solo la parte entera cuando hay decimales o unidad m3`() {
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("04521.38 m3"))
        assertEquals("12890", OcrReadingExtractor.extractIntegerReading("12890,04 m³"))
    }

    @Test
    fun `prioriza secuencia numerica pura sobre serie de medidor con letras`() {
        val raw = "MEDIDOR M-778899\nLECTURA 04521\nGAS NATURAL"
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading(raw))
    }

    @Test
    fun `tolera espacios entre digitos de odometro mecanico`() {
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("0 4 5 2 1"))
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("0 4 5 2 1 . 3 8 m3"))
        assertEquals("12890", OcrReadingExtractor.extractIntegerReading("12 890 , 04"))
    }

    @Test
    fun `normaliza caracteres ambiguos en tokens mayoritariamente numericos sin alterar palabras`() {
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("O4S21"))
        assertEquals("01482", OcrReadingExtractor.extractIntegerReading("0 I 4 8 2"))
        assertEquals("04521", OcrReadingExtractor.extractIntegerReading("0452l"))
        assertNull(OcrReadingExtractor.extractIntegerReading("GAS ISO SERIE OIS"))
    }

    @Test
    fun `extractFromElements ignora etiquetas pequenas y une digitos de la fila principal`() {
        val elements = listOf(
            OcrElement("0", left = 10, top = 50, right = 45, bottom = 140),
            OcrElement("1", left = 55, top = 50, right = 90, bottom = 140),
            OcrElement("4", left = 100, top = 52, right = 135, bottom = 142),
            OcrElement("8", left = 145, top = 48, right = 180, bottom = 138),
            OcrElement("2", left = 190, top = 50, right = 225, bottom = 140),
            OcrElement("m3", left = 240, top = 90, right = 265, bottom = 115),
            OcrElement("999", left = 20, top = 210, right = 70, bottom = 232)
        )
        assertEquals("01482", OcrReadingExtractor.extractFromElements(elements, ""))
    }

    @Test
    fun `selectBestCandidate elige por consenso entre variantes`() {
        assertEquals(
            "01482",
            OcrReadingExtractor.selectBestCandidate(listOf("01482", "01482", "0148"))
        )
        assertEquals(
            "04521",
            OcrReadingExtractor.selectBestCandidate(listOf("04521", null, "45"))
        )
        assertNull(OcrReadingExtractor.selectBestCandidate(listOf(null, "", "abc")))
    }

    @Test
    fun `retorna null cuando no hay digitos en el texto`() {
        assertNull(OcrReadingExtractor.extractIntegerReading(""))
        assertNull(OcrReadingExtractor.extractIntegerReading("GAS NATURAL SIN LECTURA"))
    }

    @Test
    fun `computeFillCenterCrop mapea franja al recorte centrado considerando aspect ratio`() {
        val band = ScanBandNormalizedRect(left = 0.06f, top = 0.37f, right = 0.94f, bottom = 0.47f)

        val crop = OcrRoiCropper.computeFillCenterCrop(
            imageWidth = 1200,
            imageHeight = 1600,
            viewWidth = 1080f,
            viewHeight = 2400f,
            band = band,
            verticalPaddingFraction = 0f,
            horizontalPaddingFraction = 0f
        )

        assertNotNull(crop)
        assertEquals(283, crop!!.left)
        assertTrue(crop.left + crop.width <= 1200)
        assertTrue(crop.top in 550..650)
        assertTrue(crop.height in 150..170)
    }

    @Test
    fun `computeIntegersCrop recorta solo subzona izquierda excluyendo decimales`() {
        val fullBand = ScanBandNormalizedRect(
            left = 0.06f,
            top = 0.37f,
            right = 0.94f,
            bottom = 0.47f,
            integersSplitFraction = 0.64f
        )

        val fullCrop = OcrRoiCropper.computeFillCenterCrop(
            imageWidth = 1200,
            imageHeight = 1600,
            viewWidth = 1080f,
            viewHeight = 2400f,
            band = fullBand
        )!!
        val integersCrop = OcrRoiCropper.computeIntegersCrop(
            imageWidth = 1200,
            imageHeight = 1600,
            viewWidth = 1080f,
            viewHeight = 2400f,
            band = fullBand
        )!!

        assertTrue(integersCrop.width < fullCrop.width * 0.72f)
        assertTrue(integersCrop.left + integersCrop.width < fullCrop.left + fullCrop.width)
    }

    @Test
    fun `computeFillCenterCrop retorna null si dimensiones son invalidas`() {
        val band = ScanBandNormalizedRect(0.1f, 0.4f, 0.9f, 0.5f)
        assertNull(OcrRoiCropper.computeFillCenterCrop(0, 1000, 1080f, 2400f, band))
        assertNull(OcrRoiCropper.computeFillCenterCrop(1000, 1000, 0f, 2400f, band))
    }

    @Test
    fun `LiveOcrConsensusTracker confirma lectura tras 2 coincidencias recientes y limpia si expira`() {
        val tracker = LiveOcrConsensusTracker(requiredMatches = 2, windowSize = 5, staleTimeoutMs = 2000L)

        val s1 = tracker.record("01482", nowMs = 1000L)
        assertEquals("01482", s1.latestCandidate)
        assertNull(s1.confirmedReading)

        // Frame ruidoso en medio
        val s2 = tracker.record("0148", nowMs = 1350L)
        assertEquals("0148", s2.latestCandidate)
        assertNull(s2.confirmedReading)

        // Segunda coincidencia confirma lectura estable
        val s3 = tracker.record("01482", nowMs = 1700L)
        assertEquals("01482", s3.confirmedReading)
        assertEquals(2, s3.matchCount)

        // Frame nulo mantiene la lectura confirmada mientras no expire
        val s4 = tracker.record(null, nowMs = 2000L)
        assertEquals("01482", s4.confirmedReading)

        // Pasado staleTimeoutMs limpia historial previo
        val s5 = tracker.record("09901", nowMs = 5000L)
        assertEquals("09901", s5.latestCandidate)
        assertNull(s5.confirmedReading)
    }
}
