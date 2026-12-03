const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("../test-support/sesion");
const XLSX = require("xlsx");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const pool = require("../src/config/database");
const app = require("../src/app");

function crearToken(rol = "ADMIN", extra = {}) {
    return jwt.sign(
        { id: 1, rol, cuadrilla_id: null, trabajador_id: null, ...extra },
        process.env.JWT_SECRET
    );
}

describe("Alertas de discrepancia y exportación .xlsx", () => {
    let server;
    let baseUrl;
    let originalGetConnection;
    let originalQuery;
    let originalExecute;
    let queries;

    beforeEach(async () => {
        queries = [];
        originalGetConnection = pool.getConnection;
        originalQuery = pool.query;
        originalExecute = pool.execute;

        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterEach(async () => {
        pool.getConnection = originalGetConnection;
        pool.query = originalQuery;
        pool.execute = originalExecute;
        await new Promise((resolve) => server.close(resolve));
    });

    it("GET /api/alertas filtra por estado y tipo_alerta, devuelve evidencia OCR y conteo de pendientes", async () => {
        const filaAlerta = {
            id: 12,
            trabajo_id: 50,
            importacion_id: null,
            lectura_ocr_id: 8,
            tipo_alerta: "MEDIDOR_DISCREPANTE",
            estado: "PENDIENTE",
            valor_excel: "MED-001",
            valor_terreno: "MED-999",
            resolucion: null,
            observacion_supervisor: null,
            resuelto_por_usuario_id: null,
            resuelto_en: null,
            created_at: "2026-11-28T10:00:00.000Z",
            cuenta_contrato: "100200300",
            aviso: "AV-50",
            tipo: "LECTURA",
            direccion: "Av. Central 123",
            localidad: "Santiago",
            medidor: "MED-001",
            resultado: "COMPLETADO",
            accion: "LECTURA EFECTIVA",
            origen_cierre: "ANDROID",
            cerrado_en: "2026-11-28 09:50:00",
            numero_sello: null,
            cuadrilla_id: 3,
            cuadrilla_nombre: "Cuadrilla Norte",
            trabajador_id: 7,
            trabajador_nombre: "Juan Pérez",
            foto_url: "202611/trabajo-50.jpg",
            indice_consumo: "12345",
            indice_ocr_sugerido: "12340",
            medidor_detectado: "MED-999",
            gps_lat: -33.45,
            gps_lng: -70.66,
            capturado_en: "2026-11-28 09:50:00",
            lectura_observacion: "Medidor reemplazado"
        };

        pool.query = async (sql, params) => {
            queries.push({ sql, params });
            if (sql.includes("COUNT(*) AS pendientes")) {
                return [[{ pendientes: 4 }]];
            }
            return [[filaAlerta]];
        };

        const tokenAdmin = crearToken("ADMIN");
        const res = await fetch(
            `${baseUrl}/api/alertas?estado=PENDIENTE&tipo_alerta=MEDIDOR_DISCREPANTE`,
            { headers: { Authorization: `Bearer ${tokenAdmin}` } }
        );
        const body = await res.json();

        assert.equal(res.status, 200);
        assert.equal(body.success, true);
        assert.equal(body.pendientes, 4);
        assert.equal(body.total, 1);
        assert.equal(body.data[0].id, 12);
        assert.equal(body.data[0].foto_url, "202611/trabajo-50.jpg");
        assert.equal(body.data[0].indice_consumo, "12345");
        assert.equal(body.data[0].gps_lat, -33.45);

        const listQuery = queries.find((q) => q.sql.includes("FROM alertas_discrepancia a"));
        assert.ok(listQuery);
        assert.match(listQuery.sql, /a\.estado = \?/);
        assert.match(listQuery.sql, /a\.tipo_alerta = \?/);
        assert.deepEqual(listQuery.params, ["PENDIENTE", "MEDIDOR_DISCREPANTE"]);

        const resTrabajador = await fetch(`${baseUrl}/api/alertas`, {
            headers: { Authorization: `Bearer ${crearToken("TRABAJADOR", { trabajador_id: 7 })}` }
        });
        assert.equal(resTrabajador.status, 403);
    });

    it("no vuelve a resolver una Alerta que ya fue atendida", async () => {
        let revertido = false;
        pool.getConnection = async () => ({
            beginTransaction: async () => {},
            execute: async sql => {
                assert.match(sql, /FOR UPDATE/);
                return [[{ id: 12, trabajo_id: 50, tipo_alerta: "MEDIDOR_DISCREPANTE", estado: "RESUELTA" }]];
            },
            rollback: async () => { revertido = true; },
            release: () => {}
        });
        const token = jwt.sign({ id: 1, rol: "ADMIN" }, process.env.JWT_SECRET);
        const respuesta = await fetch(`${baseUrl}/api/alertas/12/resolver`, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ accion: "APROBAR_MEDIDOR" })
        });
        assert.equal(respuesta.status, 409);
        assert.equal(revertido, true);
    });

    it("POST /api/alertas/:id/resolver ejecuta APROBAR_MEDIDOR, DESCARTAR, MANTENER_TERRENO, ACEPTAR_EXCEL y REABRIR_TRABAJO con historial_cambios", async () => {
        let alertaActual;
        const mockConn = {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, params) => {
                queries.push({ sql, params });
                if (sql.includes("FROM alertas_discrepancia a")) {
                    return [alertaActual ? [alertaActual] : []];
                }
                return [{ affectedRows: 1 }];
            }
        };
        pool.getConnection = async () => mockConn;

        const token = crearToken("ADMIN");

        // 1. APROBAR_MEDIDOR
        alertaActual = {
            id: 12,
            trabajo_id: 50,
            tipo_alerta: "MEDIDOR_DISCREPANTE",
            estado: "PENDIENTE",
            valor_excel: "MED-001",
            valor_terreno: "MED-999",
            medidor: "MED-001",
            resultado: "COMPLETADO",
            cuadrilla_id: 3,
            origen_cierre: "ANDROID"
        };
        let res = await fetch(`${baseUrl}/api/alertas/12/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion: "APROBAR_MEDIDOR",
                observacion_supervisor: "Validado en foto"
            })
        });
        let body = await res.json();
        assert.equal(res.status, 200);
        assert.equal(body.alerta.estado, "RESUELTA");
        assert.ok(queries.some((q) => q.sql.includes("UPDATE trabajos SET medidor = ?") && q.params[0] === "MED-999"));
        assert.ok(queries.some((q) => q.sql.includes("INSERT INTO historial_cambios") && q.params.includes("APROBAR_MEDIDOR")));

        // 2. REABRIR_TRABAJO -> resultado = 'PENDIENTE', sin borrar lecturas_ocr
        queries = [];
        alertaActual = {
            id: 13,
            trabajo_id: 51,
            tipo_alerta: "CONFLICTO_RESULTADO",
            estado: "PENDIENTE",
            valor_excel: "FALLIDO",
            valor_terreno: "COMPLETADO",
            medidor: "MED-002",
            resultado: "COMPLETADO",
            cuadrilla_id: 3,
            origen_cierre: "ANDROID"
        };
        res = await fetch(`${baseUrl}/api/alertas/13/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                accion: "REABRIR_TRABAJO",
                observacion_supervisor: "Foto borrosa, reintentar"
            })
        });
        body = await res.json();
        assert.equal(res.status, 200);
        assert.equal(body.alerta.estado, "RESUELTA");
        assert.ok(queries.some((q) => q.sql.includes("UPDATE trabajos SET resultado = 'PENDIENTE'")));
        assert.ok(!queries.some((q) => q.sql.includes("DELETE FROM lecturas_ocr")));
        assert.ok(queries.some((q) => q.sql.includes("INSERT INTO historial_cambios") && q.params.includes("REABRIR_TRABAJO")));

        // 3. ACEPTAR_EXCEL en CONFLICTO_CUADRILLA
        queries = [];
        alertaActual = {
            id: 14,
            trabajo_id: 52,
            tipo_alerta: "CONFLICTO_CUADRILLA",
            estado: "PENDIENTE",
            valor_excel: "5",
            valor_terreno: "3",
            medidor: "MED-003",
            resultado: "COMPLETADO",
            cuadrilla_id: 3,
            origen_cierre: "ANDROID"
        };
        res = await fetch(`${baseUrl}/api/alertas/14/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ accion: "ACEPTAR_EXCEL" })
        });
        assert.equal(res.status, 200);
        assert.ok(queries.some((q) => q.sql.includes("UPDATE trabajos SET cuadrilla_id = ?") && q.params[0] === 5));

        // 4. DESCARTAR y MANTENER_TERRENO + acción inválida -> 400
        queries = [];
        res = await fetch(`${baseUrl}/api/alertas/14/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ accion: "DESCARTAR" })
        });
        body = await res.json();
        assert.equal(res.status, 200);
        assert.equal(body.alerta.estado, "DESCARTADA");

        res = await fetch(`${baseUrl}/api/alertas/14/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ accion: "MANTENER_TERRENO" })
        });
        body = await res.json();
        assert.equal(res.status, 200);
        assert.equal(body.alerta.estado, "RESUELTA");

        res = await fetch(`${baseUrl}/api/alertas/14/resolver`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ accion: "ACCION_INVALIDA" })
        });
        assert.equal(res.status, 400);
    });

    it("GET /api/trabajos/exportar genera .xlsx filtrable por fechas y tipo con lecturas OCR, medidor, sello y foto_url", async () => {
        pool.query = async (sql, params) => {
            queries.push({ sql, params });
            return [[
                {
                    id: 50,
                    aviso: "AV-50",
                    cuenta_contrato: "100200300",
                    tipo: "CORTE",
                    fecha: "2026-11-28",
                    medidor: "MED-999",
                    medidor_detectado: "MED-999",
                    indice_consumo: "12345",
                    resultado: "COMPLETADO",
                    accion: "CORTE EN MEDIDOR",
                    origen_cierre: "ANDROID",
                    numero_sello: "SELLO-77",
                    cuadrilla_nombre: "Cuadrilla Norte",
                    trabajador_nombre: "Juan Pérez",
                    cerrado_en: "2026-11-28 09:50:00",
                    gps_lat: -33.45,
                    gps_lng: -70.66,
                    foto_url: "202611/trabajo-50.jpg"
                }
            ]];
        };

        const token = crearToken("ADMIN");
        const res = await fetch(
            `${baseUrl}/api/trabajos/exportar?fecha_desde=2026-11-01&fecha_hasta=2026-11-30&tipo=CORTE`,
            { headers: { Authorization: `Bearer ${token}` } }
        );

        assert.equal(res.status, 200);
        assert.match(
            res.headers.get("content-type") || "",
            /application\/vnd\.openxmlformats-officedocument\.spreadsheetml\.sheet/
        );
        assert.match(res.headers.get("content-disposition") || "", /\.xlsx/);

        const buffer = Buffer.from(await res.arrayBuffer());
        const wb = XLSX.read(buffer, { type: "buffer" });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(sheet);

        assert.equal(rows.length, 1);
        assert.equal(rows[0]["Aviso"], "AV-50");
        assert.equal(rows[0]["Cuenta Contrato"], "100200300");
        assert.equal(rows[0]["Tipo de Trabajo"], "CORTE");
        assert.equal(rows[0]["Medidor"], "MED-999");
        assert.equal(rows[0]["Índice de Consumo"], "12345");
        assert.equal(rows[0]["Número de Sello"], "SELLO-77");
        assert.equal(rows[0]["Foto Evidencia"], "202611/trabajo-50.jpg");

        const exportQuery = queries.find((q) => q.sql.includes("FROM trabajos t"));
        assert.ok(exportQuery);
        assert.match(exportQuery.sql, /DATE_ADD\('1899-12-30', INTERVAL CAST\(t\.fecha AS UNSIGNED\) DAY\)/);
        assert.match(exportQuery.sql, /ELSE t\.fecha END\) >= \?/);
        assert.match(exportQuery.sql, /ELSE t\.fecha END\) <= \?/);
        assert.match(exportQuery.sql, /t\.tipo = \?/);
        assert.deepEqual(exportQuery.params, ["2026-11-01", "2026-11-30", "CORTE"]);
    });
});
