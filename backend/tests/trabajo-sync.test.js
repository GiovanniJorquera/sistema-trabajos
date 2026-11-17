const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const app = require("../src/app");
const { TrabajoRepository } = require("../src/repositories/trabajo.repository");
const { TrabajoSyncService } = require("../src/services/trabajo-sync.service");

describe("TrabajoSyncService", () => {
    test("normaliza el ámbito y rechaza ámbitos desconocidos", async () => {
        const llamadas = [];
        const service = new TrabajoSyncService({
            async listarMotivosFallo(ambito) {
                llamadas.push(ambito);
                return [];
            }
        });

        await service.listarMotivosFallo("corte");
        assert.deepStrictEqual(llamadas, ["CORTE"]);
        await assert.rejects(
            service.listarMotivosFallo("LECTURA"),
            error => error.status === 400
        );
    });

    test("valida la asociación y el filtro de asignaciones ejecutadas", async () => {
        const llamadas = [];
        const service = new TrabajoSyncService({
            async listarMisAsignaciones(params) {
                llamadas.push(params);
                return [];
            }
        });

        await assert.rejects(
            service.listarMisAsignaciones({ rol: "TRABAJADOR" }, undefined),
            error => error.status === 403
        );
        await assert.rejects(
            service.listarMisAsignaciones({ rol: "TRABAJADOR", trabajador_id: 8 }, "si"),
            error => error.status === 400
        );

        await service.listarMisAsignaciones({
            rol: "TRABAJADOR",
            trabajador_id: "8",
            cuadrilla_id: 3
        }, "true");
        assert.deepStrictEqual(llamadas, [{
            trabajadorId: 8,
            cuadrillaId: 3,
            incluirEjecutados: true
        }]);
    });

    test("valida resultados de lote y normaliza campos de terreno", async () => {
        let llamada;
        const service = new TrabajoSyncService({
            async sincronizarBatch(params) {
                llamada = params;
                return { procesados: [12], errores: [] };
            }
        });
        const usuario = {
            id: 5,
            rol: "TRABAJADOR",
            trabajador_id: 8,
            cuadrilla_id: 3
        };

        await assert.rejects(
            service.sincronizarBatch(usuario, [{
                trabajo_id: 12,
                resultado: "FALLIDO"
            }]),
            error => error.status === 400
        );
        await assert.rejects(
            service.sincronizarBatch(usuario, [
                { trabajo_id: 12, resultado: "COMPLETADO" },
                { trabajo_id: 12, resultado: "COMPLETADO" }
            ]),
            error => error.status === 400
        );

        await service.sincronizarBatch(usuario, [{
            trabajo_id: "12",
            resultado: "completado",
            lectura_medidor: " 45890 ",
            coordenada_x: -71.5,
            coordenada_y: -33.2,
            fecha_ejecucion: "2026-11-17",
            hora_ejecucion: "14:30"
        }]);

        assert.deepStrictEqual(llamada, {
            usuario: {
                id: 5,
                rol: "TRABAJADOR",
                trabajador_id: 8,
                cuadrilla_id: 3
            },
            ipOrigen: null,
            resultados: [{
                trabajo_id: 12,
                resultado: "COMPLETADO",
                motivo_fallo_id: null,
                lectura_medidor: "45890",
                coordenada_x: -71.5,
                coordenada_y: -33.2,
                fecha_ejecucion: "2026-11-17",
                hora_ejecucion: "14:30:00"
            }]
        });
    });
});

describe("TrabajoRepository synchronization", () => {
    test("filters active catalog entries by requested type plus AMBOS", async () => {
        let query;
        const repository = new TrabajoRepository({
            async query(sql, params) {
                query = { sql, params };
                return [[{ id: 1, codigo: "CASA_CERRADA" }], []];
            }
        });

        const rows = await repository.listarMotivosFallo("CORTE");

        assert.strictEqual(rows[0].codigo, "CASA_CERRADA");
        assert.match(query.sql, /activo = TRUE/);
        assert.match(query.sql, /aplica_a = \? OR aplica_a = 'AMBOS'/);
        assert.deepStrictEqual(query.params, ["CORTE"]);
    });

    test("lists a worker's and crew's pending assignments with leader and location fields", async () => {
        let query;
        const repository = new TrabajoRepository({
            async query(sql, params) {
                query = { sql, params };
                return [[], []];
            }
        });

        await repository.listarMisAsignaciones({
            trabajadorId: 8,
            cuadrillaId: 3,
            incluirEjecutados: false
        });

        assert.match(query.sql, /t\.trabajador_id = \? OR t\.cuadrilla_id = \?/);
        assert.match(query.sql, /PENDIENTE', 'POR_REVISAR/);
        assert.match(query.sql, /cuadrilla_lider_nombre/);
        assert.match(query.sql, /coordenada_x/);
        assert.deepStrictEqual(query.params, [8, 3]);
    });

    test("commits batch updates and audits changed fields with the authenticated user", async () => {
        const calls = [];
        const trabajo = {
            id: 12,
            tipo: "CORTE",
            trabajador_id: 8,
            cuadrilla_id: 3,
            resultado: "PENDIENTE",
            accion: "Pendiente",
            motivo_fallo_id: null,
            observacion_fallo: null,
            lectura_medidor: null,
            numero_sello: null,
            coordenada_x: null,
            coordenada_y: null,
            fecha: "2026-11-17",
            hora: "09:00:00",
            evidencia_fotografica: 0
        };
        const connection = {
            async beginTransaction() { calls.push("begin"); },
            async commit() { calls.push("commit"); },
            async rollback() { calls.push("rollback"); },
            release() { calls.push("release"); },
            async query(sql, params) {
                calls.push({ sql, params });
                if (/FROM trabajos/.test(sql) && /FOR UPDATE/.test(sql)) {
                    return [[trabajo], []];
                }
                if (/FROM motivos_fallo/.test(sql)) {
                    return [[{
                        id: 4,
                        descripcion: "Casa cerrada / Sin moradores",
                        aplica_a: "AMBOS",
                        activo: 1
                    }], []];
                }
                return [{ affectedRows: 1 }, []];
            }
        };
        const repository = new TrabajoRepository({
            async getConnection() { return connection; }
        });

        const resultado = await repository.sincronizarBatch({
            usuario: {
                id: 5,
                rol: "TRABAJADOR",
                trabajador_id: 8,
                cuadrilla_id: 3
            },
            resultados: [{
                trabajo_id: 12,
                resultado: "FALLIDO",
                motivo_fallo_id: 4,
                observacion_fallo: "Sin acceso",
                coordenada_x: -71.5,
                coordenada_y: -33.2,
                fecha_ejecucion: "2026-11-17",
                hora_ejecucion: "14:30:00"
            }]
        });

        assert.deepStrictEqual(resultado, { procesados: [12], errores: [] });
        assert.ok(calls.includes("begin"));
        assert.ok(calls.includes("commit"));
        assert.ok(!calls.includes("rollback"));
        assert.ok(calls.includes("release"));

        const historyInsert = calls.find(call =>
            typeof call === "object" && /INSERT INTO historial_cambios/.test(call.sql)
        );
        assert.ok(historyInsert);
        const changes = historyInsert.params[0];
        assert.ok(changes.some(change =>
            change[0] === 12 &&
            change[1] === "resultado" &&
            change[2] === "PENDIENTE" &&
            change[3] === "FALLIDO" &&
            change[4] === 5
        ));
        const auditInsert = calls.find(call =>
            typeof call === "object" && /INSERT INTO auditoria_operaciones/.test(call.sql)
        );
        assert.ok(auditInsert);
        assert.strictEqual(auditInsert.params[0][0][0], 5);
        assert.strictEqual(auditInsert.params[0][0][1], "SINCRONIZAR_RESULTADO");
    });

    test("rolls back a batch that contains a job outside the caller's assignments", async () => {
        const calls = [];
        const connection = {
            async beginTransaction() { calls.push("begin"); },
            async commit() { calls.push("commit"); },
            async rollback() { calls.push("rollback"); },
            release() { calls.push("release"); },
            async query(sql) {
                if (/FROM trabajos/.test(sql) && /FOR UPDATE/.test(sql)) {
                    return [[{
                        id: 12,
                        tipo: "CORTE",
                        trabajador_id: 99,
                        cuadrilla_id: 100
                    }], []];
                }
                return [[], []];
            }
        };
        const repository = new TrabajoRepository({
            async getConnection() { return connection; }
        });

        await assert.rejects(
            repository.sincronizarBatch({
                usuario: {
                    id: 5,
                    rol: "TRABAJADOR",
                    trabajador_id: 8,
                    cuadrilla_id: 3
                },
                resultados: [{ trabajo_id: 12, resultado: "COMPLETADO" }]
            }),
            error => error.status === 403
        );

        assert.ok(calls.includes("rollback"));
        assert.ok(!calls.includes("commit"));
        assert.ok(calls.includes("release"));
    });

    test("rejects a failure motive for a non-cut or replacement job type", async () => {
        const calls = [];
        const connection = {
            async beginTransaction() { calls.push("begin"); },
            async commit() { calls.push("commit"); },
            async rollback() { calls.push("rollback"); },
            release() { calls.push("release"); },
            async query(sql) {
                if (/FROM trabajos/.test(sql) && /FOR UPDATE/.test(sql)) {
                    return [[{
                        id: 12,
                        tipo: "LECTURA",
                        trabajador_id: 8,
                        cuadrilla_id: 3
                    }], []];
                }
                if (/FROM motivos_fallo/.test(sql)) {
                    return [[{
                        id: 4,
                        descripcion: "Casa cerrada / Sin moradores",
                        aplica_a: "AMBOS",
                        activo: 1
                    }], []];
                }
                return [{ affectedRows: 1 }, []];
            }
        };
        const repository = new TrabajoRepository({
            async getConnection() { return connection; }
        });

        await assert.rejects(
            repository.sincronizarBatch({
                usuario: {
                    id: 5,
                    rol: "TRABAJADOR",
                    trabajador_id: 8,
                    cuadrilla_id: 3
                },
                resultados: [{
                    trabajo_id: 12,
                    resultado: "FALLIDO",
                    motivo_fallo_id: 4
                }]
            }),
            error => error.status === 400
        );

        assert.ok(calls.includes("rollback"));
        assert.ok(!calls.includes("commit"));
    });

    test("does not duplicate history or operation audit for an idempotent replay", async () => {
        const calls = [];
        const connection = {
            async beginTransaction() { calls.push("begin"); },
            async commit() { calls.push("commit"); },
            async rollback() { calls.push("rollback"); },
            release() { calls.push("release"); },
            async query(sql) {
                calls.push(sql);
                if (/FROM trabajos/.test(sql) && /FOR UPDATE/.test(sql)) {
                    return [[{
                        id: 12,
                        tipo: "CORTE",
                        trabajador_id: 8,
                        cuadrilla_id: 3,
                        resultado: "COMPLETADO",
                        accion: "Desconexión realizada",
                        motivo_fallo_id: null,
                        observacion_fallo: null
                    }], []];
                }
                return [{ affectedRows: 1 }, []];
            }
        };
        const repository = new TrabajoRepository({
            async getConnection() { return connection; }
        });

        await repository.sincronizarBatch({
            usuario: {
                id: 5,
                rol: "TRABAJADOR",
                trabajador_id: 8,
                cuadrilla_id: 3
            },
            resultados: [{ trabajo_id: 12, resultado: "COMPLETADO" }]
        });

        assert.ok(calls.includes("commit"));
        assert.ok(!calls.includes("rollback"));
        assert.ok(!calls.some(sql => /INSERT INTO historial_cambios|INSERT INTO auditoria_operaciones/.test(sql)));
    });
});

describe("Authenticated synchronization routes", () => {
    let server;
    let baseUrl;

    before(async () => {
        await new Promise(resolve => {
            server = http.createServer(app);
            server.listen(0, "127.0.0.1", () => {
                baseUrl = `http://127.0.0.1:${server.address().port}/api/trabajos`;
                resolve();
            });
        });
    });

    after(async () => {
        if (server) {
            await new Promise(resolve => server.close(resolve));
        }
    });

    test("requires a bearer token for all new endpoints", async () => {
        const responses = await Promise.all([
            fetch(`${baseUrl}/motivos-fallo`),
            fetch(`${baseUrl}/mis-asignaciones`),
            fetch(`${baseUrl}/sincronizar-batch`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ resultados: [] })
            })
        ]);

        assert.deepStrictEqual(responses.map(response => response.status), [401, 401, 401]);
    });
});
