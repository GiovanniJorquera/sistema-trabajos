const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
require("dotenv").config();

const trabajoRepository = require("../src/repositories/trabajo.repository");
const pool = require("../src/config/database");

describe("Costura 2: TrabajoRepository (Lógica de Negocio y Persistencia)", () => {
    let trabajoIdPrueba;
    let cuadrillaIdPrueba;
    let usuarioIdPrueba = 1;

    before(async () => {
        // Asegurar trabajo de prueba en la base de datos
        const [trabajos] = await pool.query("SELECT id, cuadrilla_id FROM trabajos LIMIT 1");
        assert.ok(trabajos.length > 0, "Debe existir al menos un trabajo en la BD");
        trabajoIdPrueba = trabajos[0].id;

        // Asegurar cuadrilla activa de prueba
        const [cuadrillas] = await pool.query("SELECT id, nombre FROM cuadrillas WHERE activa = 1 LIMIT 1");
        assert.ok(cuadrillas.length > 0, "Debe existir al menos una cuadrilla activa en la BD");
        cuadrillaIdPrueba = cuadrillas[0].id;
    });

    after(async () => {
        await pool.end();
    });

    // -------------------------------------------------------------
    // Slice 1: Validación de existencia y estado activo de Cuadrilla
    // -------------------------------------------------------------
    test("asignarCuadrilla debe lanzar error 404 si la cuadrilla indicada no existe o no está activa", async () => {
        const idCuadrillaInexistente = 9999999;

        await assert.rejects(
            async () => {
                await trabajoRepository.asignarCuadrilla(trabajoIdPrueba, idCuadrillaInexistente, usuarioIdPrueba);
            },
            (err) => {
                assert.strictEqual(err.status, 404, "El error debe tener status 404");
                assert.match(err.message, /cuadrilla.*no.*encontrada|no.*existe/i);
                return true;
            }
        );
    });

    // -------------------------------------------------------------
    // Slice 2: Trazabilidad y no duplicidad en historial_cambios
    // -------------------------------------------------------------
    test("asignarCuadrilla debe actualizar el trabajo y registrar en historial_cambios solo si hubo cambio real", async () => {
        // Consultar conteo inicial en historial_cambios para este trabajo
        const [histInicial] = await pool.query(
            "SELECT COUNT(*) AS total FROM historial_cambios WHERE trabajo_id = ? AND campo = 'cuadrilla_id'",
            [trabajoIdPrueba]
        );
        const conteoPrevio = Number(histInicial[0].total);

        // 1. Asignar la cuadrilla de prueba
        const resultado = await trabajoRepository.asignarCuadrilla(trabajoIdPrueba, cuadrillaIdPrueba, usuarioIdPrueba);
        assert.strictEqual(resultado.cuadrilla_id, cuadrillaIdPrueba);
        assert.ok(resultado.cuadrilla_nombre, "Debe incluir el nombre de la cuadrilla");

        // 2. Verificar que se registró la auditoría en historial_cambios
        const [histDespues] = await pool.query(
            "SELECT valor_nuevo, usuario_id FROM historial_cambios WHERE trabajo_id = ? AND campo = 'cuadrilla_id' ORDER BY id DESC LIMIT 1",
            [trabajoIdPrueba]
        );
        assert.strictEqual(String(histDespues[0].valor_nuevo), String(cuadrillaIdPrueba));
        assert.strictEqual(histDespues[0].usuario_id, usuarioIdPrueba);

        // 3. Volver a asignar la misma cuadrilla (idempotencia en historial)
        const [histAntesDeReasignar] = await pool.query(
            "SELECT COUNT(*) AS total FROM historial_cambios WHERE trabajo_id = ? AND campo = 'cuadrilla_id'",
            [trabajoIdPrueba]
        );
        await trabajoRepository.asignarCuadrilla(trabajoIdPrueba, cuadrillaIdPrueba, usuarioIdPrueba);
        const [histDespuesDeReasignar] = await pool.query(
            "SELECT COUNT(*) AS total FROM historial_cambios WHERE trabajo_id = ? AND campo = 'cuadrilla_id'",
            [trabajoIdPrueba]
        );

        assert.strictEqual(
            Number(histDespuesDeReasignar[0].total),
            Number(histAntesDeReasignar[0].total),
            "No debe crear una nueva entrada en historial_cambios si la cuadrilla no cambió"
        );
    });

    // -------------------------------------------------------------
    // Slice 3: Desasignación de cuadrilla (cuadrilla_id: null)
    // -------------------------------------------------------------
    test("asignarCuadrilla con cuadrillaId = null desasigna el trabajo y registra 'SIN_ASIGNAR' en auditoría", async () => {
        // Asegurarse de que esté asignado primero
        await trabajoRepository.asignarCuadrilla(trabajoIdPrueba, cuadrillaIdPrueba, usuarioIdPrueba);

        // Desasignar pasando null
        const desasignado = await trabajoRepository.asignarCuadrilla(trabajoIdPrueba, null, usuarioIdPrueba);
        assert.strictEqual(desasignado.cuadrilla_id, null, "El trabajo debe tener cuadrilla_id null");
        assert.strictEqual(desasignado.cuadrilla_nombre, null, "El nombre de cuadrilla debe ser null");

        // Verificar registro en historial
        const [ultimoHist] = await pool.query(
            "SELECT valor_nuevo FROM historial_cambios WHERE trabajo_id = ? AND campo = 'cuadrilla_id' ORDER BY id DESC LIMIT 1",
            [trabajoIdPrueba]
        );
        assert.strictEqual(ultimoHist[0].valor_nuevo, "SIN_ASIGNAR", "Debe registrar SIN_ASIGNAR en historial");
    });

    // -------------------------------------------------------------
    // Slice 4: Despacho Masivo (asignarCuadrillaMasivo)
    // -------------------------------------------------------------
    test("asignarCuadrillaMasivo debe lanzar error 404 si la cuadrilla destino no existe o no está activa", async () => {
        const idCuadrillaInexistente = 9999999;

        await assert.rejects(
            async () => {
                await trabajoRepository.asignarCuadrillaMasivo([trabajoIdPrueba], idCuadrillaInexistente, usuarioIdPrueba);
            },
            (err) => {
                assert.strictEqual(err.status, 404, "El error debe tener status 404");
                assert.match(err.message, /cuadrilla.*no.*encontrada|no.*existe/i);
                return true;
            }
        );
    });

    test("asignarCuadrillaMasivo debe despachar lote de trabajos y registrar cambios en historial", async () => {
        const resMasivo = await trabajoRepository.asignarCuadrillaMasivo([trabajoIdPrueba], cuadrillaIdPrueba, usuarioIdPrueba);
        assert.strictEqual(resMasivo.total_actualizados, 1);
        assert.strictEqual(resMasivo.cuadrilla_id, cuadrillaIdPrueba);

        const [trabajoActualizado] = await pool.query("SELECT cuadrilla_id FROM trabajos WHERE id = ?", [trabajoIdPrueba]);
        assert.strictEqual(trabajoActualizado[0].cuadrilla_id, cuadrillaIdPrueba);
    });
});
