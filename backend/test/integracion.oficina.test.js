const { describe, test, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const crypto = require("node:crypto");
const jwt = require("../test-support/sesion");
const XLSX = require("xlsx");

process.env.JWT_SECRET ||= crypto.randomUUID();
const pool = require("../src/config/database");
const app = require("../src/app");

describe("Integración de Oficina", () => {
    let server;
    let baseUrl;
    let original;
    let adminVigente;
    let consultas;

    beforeEach(async () => {
        original = { query: pool.query, execute: pool.execute, getConnection: pool.getConnection };
        consultas = [];
        adminVigente = true;
        pool.query = async () => { throw new Error("Consulta imprevista"); };
        pool.getConnection = async () => { throw new Error("Conexión imprevista"); };
        pool.execute = async () => { throw new Error("Consulta preparada imprevista"); };
        server = http.createServer(app);
        await new Promise((resolve, reject) => {
            server.once("error", reject);
            server.listen(0, "127.0.0.1", resolve);
        });
        baseUrl = `http://127.0.0.1:${server.address().port}/api`;
    });

    afterEach(async () => {
        Object.assign(pool, original);
        if (server.listening) await new Promise(resolve => server.close(resolve));
    });

    function pedir(ruta, rol = "ADMIN", method = "GET", body) {
        const token = jwt.sign({ id: 1, rol }, process.env.JWT_SECRET);
        jwt.cuentas.get(1).activo = adminVigente;
        return fetch(baseUrl + ruta, {
            method,
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: body === undefined ? undefined : JSON.stringify(body)
        });
    }

    test("CONTADOR consulta Todos con búsqueda y resultado, OFICINA conserva su restricción", async () => {
        pool.query = async (sql, params) => {
            consultas.push({ sql, params });
            if (sql.includes("total_general")) return [[{ pendientes: 0, corte: 0, reposicion: 0, fallidas: 0, total_general: 1 }]];
            if (sql.includes("AS total")) return [[{ total: 1 }]];
            return [[{ id: 10, tipo: "LECTURA", resultado: "COMPLETADO" }]];
        };
        const resp = await pedir("/trabajos?busqueda=A%25&resultado=COMPLETADO&tipo=LECTURA", "CONTADOR");
        assert.equal(resp.status, 200);
        const body = await resp.json();
        assert.equal(body.conteos.ALL, 1);
        assert.equal(body.total, 1);
        assert.equal(consultas.length, 2);
        assert.ok(consultas.every(q => q.params.includes("%A!%%")));
        assert.ok(consultas.every(q => q.params.includes("LECTURA")));
        assert.equal((await pedir("/trabajos", "OFICINA")).status, 403);
        consultas.length = 0;
        assert.equal((await pedir("/trabajos?vista=PENDIENTES", "CONTADOR")).status, 200);
        assert.equal(consultas.length, 3);
        assert.equal((await pedir("/trabajos?fecha_desde=ayer", "CONTADOR")).status, 400);
        assert.equal((await pedir("/trabajos?vista=CORTE&vista=REPOSICION", "CONTADOR")).status, 400);
    });

    test("despacho deduplica el lote y confirma la escritura junto al historial", async () => {
        pool.getConnection = async () => ({
            beginTransaction: async () => consultas.push("begin"),
            execute: async () => [[{ id: 7 }]],
            query: async (sql, params) => {
                consultas.push({ sql, params });
                if (sql.includes("FOR UPDATE")) return [[
                    { id: 5, cuadrilla_id: null, trabajador_id: null, resultado: "PENDIENTE" },
                    { id: 6, cuadrilla_id: 7, trabajador_id: null, resultado: "PENDIENTE" }
                ]];
                return [[]];
            },
            commit: async () => consultas.push("commit"),
            rollback: async () => consultas.push("rollback"),
            release: () => consultas.push("release")
        });
        const resp = await pedir("/trabajos/asignar-masivo", "ADMIN", "POST", { trabajo_ids: [5, 5, 6], cuadrilla_id: 7 });
        assert.equal(resp.status, 200);
        assert.equal((await resp.json()).data.total_actualizados, 1);
        assert.deepEqual(consultas[1].params, [[5, 6]]);
        assert.deepEqual(consultas[2].params, [7, [5]]);
        assert.match(consultas[3].sql, /valor_anterior/);
        assert.deepEqual(consultas[3].params, [[[5, 1, "ASIGNAR_CUADRILLA", "cuadrilla_id", null, 7]]]);
        assert.deepEqual(consultas.slice(-2), ["commit", "release"]);
    });

    test("despacho rechaza un Cierre Android y revierte el lote", async () => {
        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            query: async sql => {
                assert.match(sql, /FOR UPDATE/);
                return [[{ id: 5, cuadrilla_id: 7, trabajador_id: null, resultado: "POR_REVISAR", origen_cierre: "ANDROID" }]];
            },
            commit: async () => assert.fail("El lote debía revertirse"),
            rollback: async () => consultas.push("rollback"),
            release: () => consultas.push("release")
        });
        const resp = await pedir("/trabajos/5/cuadrilla", "ADMIN", "PUT", { cuadrilla_id: null });
        assert.equal(resp.status, 409);
        assert.deepEqual(consultas, ["rollback", "release"]);
        assert.equal((await pedir("/trabajos/5/cuadrilla", "CONTADOR", "PUT", { cuadrilla_id: null })).status, 403);
    });

    test("administración comprueba el rol vigente y protege la propia cuenta", async () => {
        assert.equal((await pedir("/usuarios", "CONTADOR")).status, 403);
        adminVigente = false;
        assert.equal((await pedir("/usuarios")).status, 401);
        adminVigente = true;
        assert.equal((await pedir("/usuarios/1/estado", "ADMIN", "PATCH", { activo: false })).status, 409);
        const resp = await pedir("/usuarios", "ADMIN", "POST", { nombre_usuario: "Personal", rol: "TRABAJADOR", password: "local-fixture" });
        assert.equal(resp.status, 400);
    });

    test("rechaza designar un líder ajeno a la cuadrilla", async () => {
        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async sql => {
                if (sql.includes("FOR UPDATE") && sql.includes("FROM cuadrillas")) return [[{ id: 7 }]];
                if (sql.startsWith("SELECT")) return [[]];
                assert.fail("Se intentó modificar la cuadrilla con un líder inválido");
            },
            commit: async () => assert.fail("La edición debía revertirse"),
            rollback: async () => consultas.push("rollback"),
            release: () => consultas.push("release")
        });
        const resp = await pedir("/administracion/cuadrillas/7", "ADMIN", "PUT", { nombre: "Norte", activa: true, lider_id: 3 });
        assert.equal(resp.status, 409);
        assert.deepEqual(consultas, ["rollback", "release"]);
    });

    test("exporta un resumen real agrupado por fecha de Cierre y Resultado", async () => {
        pool.query = async (sql, params) => {
            assert.match(sql, /GROUP BY fecha_cierre, t.tipo, t.resultado, cuadrilla/);
            assert.deepEqual(params, ["2026-11-01", "2026-11-30", "LECTURA"]);
            return [[{ fecha_cierre: "2026-11-02", tipo: "LECTURA", resultado: "COMPLETADO", cuadrilla: "Norte", total: 4 }]];
        };
        const resp = await pedir("/trabajos/exportar-resumen?fecha_desde=2026-11-01&fecha_hasta=2026-11-30&tipo=LECTURA");
        assert.equal(resp.status, 200);
        assert.equal((await pedir("/trabajos/exportar-resumen?fecha_desde=2026-11-01&fecha_hasta=2026-11-30&tipo=LECTURA", "OFICINA")).status, 200);
        assert.equal((await pedir("/trabajos/exportar-resumen", "CONTADOR")).status, 403);
        assert.equal((await pedir("/importaciones/validar", "OFICINA", "POST")).status, 403);
        const libro = XLSX.read(await resp.arrayBuffer());
        assert.deepEqual(XLSX.utils.sheet_to_json(libro.Sheets["Resumen de Cierres"]), [
            { "Fecha de Cierre": "2026-11-02", "Tipo de Trabajo": "LECTURA", Resultado: "COMPLETADO", Cuadrilla: "Norte", Trabajos: 4 }
        ]);
    });
});
