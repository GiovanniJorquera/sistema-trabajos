package cl.sistematrabajos.app.ocr

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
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
    fun `retorna null cuando no hay digitos en el texto`() {
        assertNull(OcrReadingExtractor.extractIntegerReading(""))
        assertNull(OcrReadingExtractor.extractIntegerReading("GAS NATURAL SIN LECTURA"))
    }
}
