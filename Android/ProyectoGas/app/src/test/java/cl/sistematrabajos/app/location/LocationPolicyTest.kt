package cl.sistematrabajos.app.location

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class LocationPolicyTest {
    private val policy = LocationPolicy(maxFreshAgeMs = 5_000, maxStoredAgeMs = 30_000, maxAccuracyMeters = 100f)

    @Test fun aplicaAntiguedadDistintaSegunOrigen() {
        assertFalse(policy.accepts(5_001, 30f, stored = false))
        assertTrue(policy.accepts(5_001, 30f, stored = true))
        assertFalse(policy.accepts(30_001, 30f, stored = true))
        assertFalse(policy.accepts(-1, 30f, stored = true))
    }

    @Test fun usaLaPrecisionSoloCuandoExisteUnaToleranciaConfigurada() {
        assertTrue(policy.accepts(0, 100f, stored = false))
        assertFalse(policy.accepts(0, 101f, stored = false))
        assertFalse(policy.accepts(0, null, stored = true))
        assertTrue(LocationPolicy().accepts(0, null, stored = true))
    }
}
