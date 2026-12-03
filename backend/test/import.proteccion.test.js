const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("../test-support/sesion");
const XLSX = require("xlsx");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const pool = require("../src/config/database");
const app = require("../src/app");

function crearExcelBuffer(filas, nombreHoja = "Datos") {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, nombreHoja);
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

function crearTokenAdmin() {
    return jwt.sign(
        { id: 1, rol: "ADMIN", cuadrilla_id: null, trabajador_id: null },
        process.env.JWT_SECRET
    );
}

async function enviarImportacion({ baseUrl, token, buffer, tipo, nombre = "test.xlsx", ruta = "preview" }) {
    const form = new FormData();
    form.append("tipo", tipo);
    form.append(
        "archivo",
        new Blob([buffer], {
            type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        }),
        nombre
    );

    const response = await fetch(`${baseUrl}/api/importaciones/${ruta}`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        },
        body: form
    });
    const body = await response.json();
    return { status: response.status, body };
}

describe("POST /api/importaciones/preview - derivación de cuadrilla y protección ANDROID", () => {
    let server;
    let baseUrl;
    let originalGetConnection;
    let queries;

    beforeEach(async () => {
        queries = [];
        originalGetConnection = pool.getConnection;
        server = http.createServer(app);
        await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterEach(async () => {
        pool.getConnection = originalGetConnection;
        await new Promise(resolve => server.close(resolve));
    });

    function instalarFakePool({ trabajadorRow = null, cuadrillaRow = null, trabajoExistente = null } = {}) {
        const fakeConn = {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, params = []) => {
                queries.push({ sql, params });

                if (sql.includes("INSERT INTO importaciones")) {
                    return [{ insertId: 42 }];
                }
                if (sql.includes("FROM trabajadores")) {
                    return [trabajadorRow ? [trabajadorRow] : []];
                }
                if (sql.includes("INSERT INTO trabajadores")) {
                    return [{ insertId: 99 }];
                }
                if (sql.includes("FROM cuadrillas")) {
                    return [cuadrillaRow ? [cuadrillaRow] : []];
                }
                if (sql.includes("INSERT INTO cuadrillas")) {
                    return [{ insertId: 55 }];
                }
                if (sql.includes("FROM trabajos") && sql.includes("WHERE tipo = ? AND aviso = ?")) {
                    return [trabajoExistente ? [trabajoExistente] : []];
                }
                return [{ insertId: 1, affectedRows: 1 }];
            }
        };

        pool.getConnection = async () => fakeConn;
    }

    it("valida la planilla sin solicitar conexión MySQL", async () => {
        pool.getConnection = async () => assert.fail("La validación no debe abrir una conexión");
        const buffer = crearExcelBuffer([
            { "Id Servicio": "100200", "Fecha Lectura": "2026-11-15", "Clave Lect.": "LECTURA EFECTIVA" },
            { "Id Servicio": "", "Fecha Lectura": "2026-11-15", "Clave Lect.": "LECTURA EFECTIVA" }
        ]);
        const { status, body } = await enviarImportacion({ baseUrl, token: crearTokenAdmin(), buffer, tipo: "LECTURA", ruta: "validar" });
        assert.equal(status, 200);
        assert.deepEqual(body.resumen, { total: 2, registros_validos: 1, registros_error: 1, observaciones: 0 });
        assert.equal(body.importacion_id, undefined);
        const sinPermiso = jwt.sign({ id: 2, rol: "TRABAJADOR" }, process.env.JWT_SECRET);
        assert.equal((await enviarImportacion({ baseUrl, token: sinPermiso, buffer, tipo: "LECTURA", ruta: "validar" })).status, 403);
    });

    it("deriva cuadrilla_id desde el Trabajador al importar LECTURA y protege columnas ANDROID en ON DUPLICATE KEY UPDATE", async () => {
        instalarFakePool({
            trabajadorRow: { id: 7, cuadrilla_id: 3 },
            trabajoExistente: null
        });

        const buffer = crearExcelBuffer([
            {
                "Cod Lector": "11111111-1",
                "Nombre Lector": "Juan Perez",
                "Id Servicio": "100200",
                "Fecha Lectura": "2026-11-15",
                "Clave Lect.": "LECTURA EFECTIVA",
                "Clave Obs.": "Obs de prueba"
            }
        ]);

        const { status, body } = await enviarImportacion({
            baseUrl,
            token: crearTokenAdmin(),
            buffer,
            tipo: "LECTURA"
        });

        assert.equal(status, 200);
        assert.equal(body.success, true);
        assert.equal(body.resumen.observaciones, 1);

        const insertTrabajo = queries.find(q => q.sql.includes("INSERT INTO trabajos"));
        assert.ok(insertTrabajo, "Debe ejecutar INSERT INTO trabajos");
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*resultado,\s*VALUES\(resultado\)\)/);
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*cuadrilla_id,\s*VALUES\(cuadrilla_id\)\)/);
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*trabajador_id,\s*VALUES\(trabajador_id\)\)/);
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*origen_cierre,\s*VALUES\(origen_cierre\)\)/);
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*cerrado_en,\s*VALUES\(cerrado_en\)\)/);

        // cuadrilla_id = 3 (derivado del trabajador) y trabajador_id = 7 deben ir en los parámetros del INSERT
        assert.ok(insertTrabajo.params.includes(3), "Debe incluir cuadrilla_id = 3 derivado del trabajador");
        assert.ok(insertTrabajo.params.includes(7), "Debe incluir trabajador_id = 7");
        assert.ok(insertTrabajo.params.includes("Obs de prueba"), "Debe incluir observacion de Clave Obs.");
    });

    it("ignora estados intermedios (PENDIENTE / EN RUTA) sin generar alerta sobre trabajo cerrado por ANDROID", async () => {
        instalarFakePool({
            cuadrillaRow: { id: 3 },
            trabajoExistente: {
                id: 101,
                cuenta_contrato: "100200",
                cuadrilla_id: 3,
                trabajador_id: 7,
                resultado: "COMPLETADO",
                origen_cierre: "ANDROID"
            }
        });

        const buffer = crearExcelBuffer([
            {
                "Aviso": "AV-101",
                "Cuenta Contrato": "100200",
                "Accion": "",
                "Cuadrilla": "3",
                "Estado Plataforma": "EN RUTA"
            }
        ]);

        const { status, body } = await enviarImportacion({
            baseUrl,
            token: crearTokenAdmin(),
            buffer,
            tipo: "CORTE"
        });

        assert.equal(status, 200);
        assert.equal(body.success, true);

        const alertas = queries.filter(q => q.sql.includes("INSERT INTO alertas_discrepancia"));
        assert.equal(alertas.length, 0, "No debe crear alertas para estados intermedios PENDIENTE / EN RUTA");
    });

    it("genera CONFLICTO_RESULTADO y CONFLICTO_CUADRILLA cuando Excel trae resultado final distinto o cambio de cuadrilla sobre cierre ANDROID", async () => {
        instalarFakePool({
            cuadrillaRow: { id: 5 },
            trabajoExistente: {
                id: 102,
                cuenta_contrato: "100200",
                cuadrilla_id: 3,
                trabajador_id: 7,
                resultado: "COMPLETADO",
                origen_cierre: "ANDROID"
            }
        });

        const buffer = crearExcelBuffer([
            {
                "Aviso": "AV-102",
                "Cuenta Contrato": "100200",
                "Accion": "CASA CERRADA",
                "Cuadrilla": "5",
                "Estado Plataforma": "ATENDIDO"
            }
        ]);

        const { status, body } = await enviarImportacion({
            baseUrl,
            token: crearTokenAdmin(),
            buffer,
            tipo: "CORTE"
        });

        assert.equal(status, 200);
        assert.equal(body.success, true);

        const alertas = queries.filter(q => q.sql.includes("INSERT INTO alertas_discrepancia"));
        assert.equal(alertas.length, 2, "Debe generar 2 alertas: CONFLICTO_RESULTADO y CONFLICTO_CUADRILLA");

        const tiposAlerta = alertas.map(a => a.params[2]);
        assert.ok(tiposAlerta.includes("CONFLICTO_RESULTADO"));
        assert.ok(tiposAlerta.includes("CONFLICTO_CUADRILLA"));
    });

    it("protege medidor en ON DUPLICATE KEY UPDATE cuando origen_cierre = 'ANDROID'", async () => {
        instalarFakePool({
            cuadrillaRow: { id: 3 },
            trabajoExistente: {
                id: 103,
                cuenta_contrato: "100200",
                cuadrilla_id: 3,
                trabajador_id: 7,
                resultado: "COMPLETADO",
                origen_cierre: "ANDROID",
                medidor: "MED-APROBADO"
            }
        });

        const buffer = crearExcelBuffer([
            {
                "Aviso": "AV-103",
                "Cuenta Contrato": "100200",
                "Accion": "",
                "Cuadrilla": "3",
                "Medidor": "MED-EXCEL-ANTIGUO",
                "Estado Plataforma": "EN RUTA"
            }
        ]);

        const { status, body } = await enviarImportacion({
            baseUrl,
            token: crearTokenAdmin(),
            buffer,
            tipo: "CORTE"
        });

        assert.equal(status, 200);
        assert.equal(body.success, true);

        const insertTrabajo = queries.find(q => q.sql.includes("INSERT INTO trabajos"));
        assert.ok(insertTrabajo, "Debe ejecutar INSERT INTO trabajos");
        assert.match(insertTrabajo.sql, /IF\(origen_cierre = 'ANDROID',\s*medidor,\s*VALUES\(medidor\)\)/);
    });
});
