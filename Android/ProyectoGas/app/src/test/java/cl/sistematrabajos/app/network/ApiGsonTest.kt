package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.model.MotivoFalloDto
import cl.sistematrabajos.app.model.ResultadoSyncRequest
import cl.sistematrabajos.app.model.SyncBatchRequest
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiGsonTest {
    @Test
    fun parsesMysqlBooleanNumbersAndJsonBooleans() {
        val gson = ApiGson.create()
        val numeric = gson.fromJson(
            """{"id":1,"codigo":"SIN_ACCESO","descripcion":"Sin acceso","aplica_a":"AMBOS","requiere_foto":1,"activo":0}""",
            MotivoFalloDto::class.java
        )
        val jsonBoolean = gson.fromJson(
            """{"id":2,"codigo":"CASA_CERRADA","descripcion":"Casa cerrada","aplica_a":"CORTE","requiere_foto":false,"activo":true}""",
            MotivoFalloDto::class.java
        )

        assertTrue(numeric.requiereFoto)
        assertFalse(numeric.activo)
        assertFalse(jsonBoolean.requiereFoto)
        assertTrue(jsonBoolean.activo)
    }

    @Test
    fun serializesTheBatchContractIncludingNullEvidence() {
        val json = ApiGson.create().toJson(
            SyncBatchRequest(
                resultados = listOf(
                    ResultadoSyncRequest(
                        trabajoId = 12,
                        resultado = "COMPLETADO",
                        lecturaMedidor = "45890",
                        numeroSello = "S-9981",
                        motivoFalloId = null,
                        observacionFallo = null,
                        coordenadaX = -71.5512,
                        coordenadaY = -33.0245,
                        fechaEjecucion = "2026-11-17",
                        horaEjecucion = "14:30:00"
                    )
                )
            )
        )

        assertTrue(json.contains("\"trabajo_id\":12"))
        assertTrue(json.contains("\"fecha_ejecucion\":\"2026-11-17\""))
        assertTrue(json.contains("\"evidencia_fotografica\":null"))
    }
}
