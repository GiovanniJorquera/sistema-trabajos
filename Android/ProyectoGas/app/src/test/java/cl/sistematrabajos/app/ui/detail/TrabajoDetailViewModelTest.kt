package cl.sistematrabajos.app.ui.detail

import cl.sistematrabajos.app.MainDispatcherRule
import cl.sistematrabajos.app.data.repository.TrabajosRepository
import cl.sistematrabajos.app.model.HealthResponse
import cl.sistematrabajos.app.model.LoginRequest
import cl.sistematrabajos.app.model.LoginResponse
import cl.sistematrabajos.app.model.Trabajo
import cl.sistematrabajos.app.model.TrabajosResponse
import cl.sistematrabajos.app.network.ApiService
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import retrofit2.Response

@OptIn(ExperimentalCoroutinesApi::class)
class TrabajoDetailViewModelTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    private class FakeApiService(private val trabajo: Trabajo) : ApiService {
        override suspend fun checkHealth(): Response<HealthResponse> =
            Response.success(HealthResponse("ok", null))

        override suspend fun login(request: LoginRequest): Response<LoginResponse> =
            Response.success(LoginResponse(false, null, null, null))

        override suspend fun getTrabajos(tipo: String?, estado: String?): Response<TrabajosResponse> =
            Response.success(TrabajosResponse(true, listOf(trabajo), 1))
    }

    private fun crearTrabajo(
        id: Int = 1,
        tipo: String = "LECTURA",
        medidor: String? = "M-778899"
    ) = Trabajo(
        id = id,
        cuentaContrato = "90045120",
        aviso = "409182",
        fecha = "2026-11-28",
        hora = "09:30",
        tipo = tipo,
        accion = null,
        cuadrillaId = 5,
        nombreCuadrilla = "Cuadrilla Norte",
        estadoPlataforma = "EN RUTA",
        estadoRespuesta = null,
        resultado = "PENDIENTE",
        direccion = "Av. Los Carrera 450",
        localidad = "Concepción",
        medidor = medidor
    )

    private fun createViewModel(trabajo: Trabajo): TrabajoDetailViewModel {
        return TrabajoDetailViewModel(
            trabajosRepository = TrabajosRepository(FakeApiService(trabajo)),
            trabajoId = trabajo.id
        )
    }

    @Test
    fun `ocr prellena indice de consumo y marca correccion cuando el trabajador lo edita`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA"))

        vm.onPhotoCaptured("/tmp/foto_1.jpg", "04521")
        assertEquals("/tmp/foto_1.jpg", vm.formState.value.fotoPath)
        assertEquals("04521", vm.formState.value.ocrSugerido)
        assertEquals("04521", vm.formState.value.indiceConsumo)
        assertFalse(vm.formState.value.corregidoPorTrabajador)

        vm.onIndiceConsumoChanged("04522")
        assertEquals("04522", vm.formState.value.indiceConsumo)
        assertTrue(vm.formState.value.corregidoPorTrabajador)
    }

    @Test
    fun `catalogo de acciones de Lectura incluye LECTURA EFECTIVA y causales de falla canonicas`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA"))
        val labels = vm.accionesDisponibles.value.map { it.label }

        assertEquals(
            listOf(
                "LECTURA EFECTIVA",
                "CASA CERRADA",
                "SIN ACCESO",
                "MEDIDOR ILEGIBLE",
                "SIN MEDIDOR",
                "OBSTACULO / PELIGRO"
            ),
            labels
        )
    }

    @Test
    fun `validacion exige fotografia obligatoria al cerrar trabajo`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA", medidor = "M-778899"))
        vm.onMedidorCoincideChanged(true)
        vm.onIndiceConsumoChanged("04521")

        val ok = vm.confirmarCierre()
        assertFalse(ok)
        assertTrue(vm.formState.value.validationErrors.any { it.contains("fotografía", ignoreCase = true) })
        assertNull(vm.cierreConfirmado.value)
    }

    @Test
    fun `lectura efectiva exige indice de consumo entero mientras causal de falla permite omitirlo`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "LECTURA", medidor = "M-778899"))
        vm.onPhotoCaptured("/tmp/foto.jpg", null)
        vm.onMedidorCoincideChanged(true)
        vm.onAccionSelected("LECTURA EFECTIVA")

        assertFalse(vm.confirmarCierre())
        assertTrue(vm.formState.value.validationErrors.any { it.contains("índice", ignoreCase = true) })

        vm.onAccionSelected("CASA CERRADA")
        assertTrue(vm.confirmarCierre())
        assertEquals("FALLIDO", vm.cierreConfirmado.value?.resultado)
    }

    @Test
    fun `medidor discrepante o faltante en sistema exige medidor real y marca alerta de discrepancia`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "CORTE", medidor = "M-110022"))
        vm.onPhotoCaptured("/tmp/corte.jpg", "12890")
        vm.onMedidorCoincideChanged(false)

        assertFalse(vm.confirmarCierre())
        assertTrue(vm.formState.value.validationErrors.any { it.contains("medidor", ignoreCase = true) })

        vm.onMedidorRealChanged("M-991122")
        vm.onNumeroSelloChanged("S-88412")
        assertTrue(vm.confirmarCierre())

        val cierre = vm.cierreConfirmado.value
        assertNotNull(cierre)
        assertTrue(cierre!!.hayDiscrepanciaMedidor)
        assertEquals("M-991122", cierre.medidorDetectado)
        assertEquals("S-88412", cierre.numeroSello)
    }

    @Test
    fun `corte permite numero de sello opcional`() = runTest {
        val vm = createViewModel(crearTrabajo(tipo = "CORTE", medidor = "M-778899"))
        vm.onPhotoCaptured("/tmp/corte.jpg", "04521")
        vm.onMedidorCoincideChanged(true)

        assertTrue(vm.confirmarCierre())
        assertNull(vm.cierreConfirmado.value?.numeroSello)
    }
}
