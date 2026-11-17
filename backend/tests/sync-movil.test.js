const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const path = require("path");
const fs = require("fs");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = require("../src/app");
const pool = require("../src/config/database");

describe("Sincronización Móvil Offline-First (ADR 0002 / Ticket 06)", () => {
    let server;
    let baseUrl;
    let tokenTrabajador;
    let tokenAdmin;
    let testTrabajadorId;
    let testCuadrillaId;
    let testTrabajoId;
    let testUsuarioId;

    before(async () => {
        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}/api`;
                resolve();
            });
        });

        // Asegurar cuadrilla de prueba activa
        const [cRes] = await pool.query(
            "INSERT INTO cuadrillas (nombre, codigo, activa) VALUES ('Cuadrilla Test Sync', 'C-SYNC', 1)"
        );
        testCuadrillaId = cRes.insertId;

        // Asegurar trabajador de prueba
        const [tRes] = await pool.query(
            "INSERT INTO trabajadores (rut, nombre, cuadrilla_id, activo) VALUES ('99.999.999-9', 'Técnico Móvil Test', ?, 1)",
            [testCuadrillaId]
        );
        testTrabajadorId = tRes.insertId;

        // Asegurar usuario de prueba
        const [uRes] = await pool.query(
            "INSERT INTO usuarios (nombre_usuario, password_hash, rol, trabajador_id, activo) VALUES ('tecnico_sync@test.cl', 'hash123', 'TRABAJADOR', ?, 1)",
            [testTrabajadorId]
        );
        testUsuarioId = uRes.insertId;

        // Asegurar trabajo de prueba asignado a la cuadrilla
        const [trRes] = await pool.query(
            `INSERT INTO trabajos (cuenta_contrato, aviso, tipo, accion, cuadrilla_id, fecha, resultado, direccion, localidad, medidor)
             VALUES ('999001', 'AV-SYNC-1', 'CORTE', 'CORTE PENDIENTE', ?, CURDATE(), 'PENDIENTE', 'Calle Test 123', 'Santiago', 'M-8899')`,
            [testCuadrillaId]
        );
        testTrabajoId = trRes.insertId;

        const secret = process.env.JWT_SECRET || "secreto_test";
        tokenTrabajador = jwt.sign(
            { id: testUsuarioId, nombre_usuario: "tecnico_sync", rol: "TRABAJADOR", trabajador_id: testTrabajadorId, cuadrilla_id: testCuadrillaId },
            secret
        );
        tokenAdmin = jwt.sign(
            { id: testUsuarioId, nombre_usuario: "admin_sync", rol: "ADMIN" },
            secret
        );
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        // Cleanup test data
        try {
            if (testTrabajoId) await pool.query("DELETE FROM trabajos WHERE id = ?", [testTrabajoId]);
            if (testUsuarioId) await pool.query("DELETE FROM usuarios WHERE id = ?", [testUsuarioId]);
            if (testTrabajadorId) await pool.query("DELETE FROM trabajadores WHERE id = ?", [testTrabajadorId]);
            if (testCuadrillaId) await pool.query("DELETE FROM cuadrillas WHERE id = ?", [testCuadrillaId]);
        } catch (e) {
            // ignore cleanup errors
        }
        await pool.end();
    });

    function request(subpath, options = {}) {
        return new Promise((resolve, reject) => {
            const cleanPath = subpath.startsWith("/") ? subpath : `/${subpath}`;
            const url = `${baseUrl}${cleanPath}`;
            const req = http.request(url, {
                method: options.method || "GET",
                headers: options.headers || {}
            }, (res) => {
                let body = "";
                res.on("data", chunk => body += chunk);
                res.on("end", () => {
                    let json = null;
                    try { json = JSON.parse(body); } catch (_) {}
                    resolve({ status: res.statusCode, headers: res.headers, body: json || body });
                });
            });
            req.on("error", reject);
            if (options.body) {
                if (typeof options.body === "string" || Buffer.isBuffer(options.body)) {
                    req.write(options.body);
                } else {
                    req.write(JSON.stringify(options.body));
                }
            }
            req.end();
        });
    }

    test("1. GET /api/catalogos/motivos-fallo retorna lista de 10 causales canónicas", async () => {
        const res = await request("/catalogos/motivos-fallo", {
            headers: { Authorization: `Bearer ${tokenTrabajador}` }
        });
        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.ok(Array.isArray(res.body.data));
        assert.ok(res.body.data.length >= 10);
        const codigos = res.body.data.map(m => m.codigo);
        assert.ok(codigos.includes("CASA_CERRADA"));
        assert.ok(codigos.includes("FUGA_RIESGO"));
    });

    test("2. GET /api/trabajos/mis-asignaciones retorna trabajos asignados a la cuadrilla del trabajador", async () => {
        const res = await request("/trabajos/mis-asignaciones", {
            headers: { Authorization: `Bearer ${tokenTrabajador}` }
        });
        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.ok(res.body.cuadrilla);
        assert.equal(res.body.cuadrilla.id, testCuadrillaId);
        assert.ok(Array.isArray(res.body.data));
        assert.ok(res.body.data.some(t => t.id === testTrabajoId));
    });

    test("3. POST /api/trabajos/sincronizar-batch procesa resultados en lote e idempotentemente", async () => {
        const payload = {
            resultados: [
                {
                    trabajo_id: testTrabajoId,
                    resultado: "COMPLETADO",
                    lectura_medidor: "55443",
                    numero_sello: "S-1029",
                    latitud: -33.4372,
                    longitud: -70.6506,
                    timestamp_terreno: "2026-11-17T01:30:00Z"
                }
            ]
        };

        const res = await request("/trabajos/sincronizar-batch", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenTrabajador}`,
                "Content-Type": "application/json"
            },
            body: payload
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.ok(res.body.procesados.includes(testTrabajoId));

        // Verificar persistencia en base de datos
        const [rows] = await pool.query(
            "SELECT resultado, accion, lectura_medidor, numero_sello FROM trabajos WHERE id = ?",
            [testTrabajoId]
        );
        assert.equal(rows[0].resultado, "COMPLETADO");
        assert.equal(rows[0].lectura_medidor, "55443");
        assert.equal(rows[0].numero_sello, "S-1029");

        // Verificar trazabilidad en historial_cambios
        const [hist] = await pool.query(
            "SELECT * FROM historial_cambios WHERE trabajo_id = ? ORDER BY id DESC",
            [testTrabajoId]
        );
        assert.ok(hist.length > 0, "Debe registrar cambios en historial_cambios");

        // Verificar idempotencia: enviar nuevamente el lote
        const res2 = await request("/trabajos/sincronizar-batch", {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenTrabajador}`,
                "Content-Type": "application/json"
            },
            body: payload
        });
        assert.equal(res2.status, 200);
        assert.equal(res2.body.success, true);
        assert.ok(res2.body.procesados.includes(testTrabajoId));
    });

    test("4. POST /api/trabajos/:id/evidencias sube archivo y registra evidencia", async () => {
        // Construir multipart form data manual
        const boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW";
        const fileContent = "Fake image binary content for testing OCR & photo capture";
        const parts = [
            `--${boundary}\r\nContent-Disposition: form-data; name="tipo_evidencia"\r\n\r\nMEDIDOR\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="latitud"\r\n\r\n-33.4372\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="longitud"\r\n\r\n-70.6506\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="timestamp"\r\n\r\n2026-11-17T01:30:00Z\r\n`,
            `--${boundary}\r\nContent-Disposition: form-data; name="foto"; filename="medidor_test.jpg"\r\nContent-Type: image/jpeg\r\n\r\n${fileContent}\r\n`,
            `--${boundary}--\r\n`
        ];
        const bodyBuffer = Buffer.from(parts.join(""));

        const res = await request(`/trabajos/${testTrabajoId}/evidencias`, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${tokenTrabajador}`,
                "Content-Type": `multipart/form-data; boundary=${boundary}`,
                "Content-Length": bodyBuffer.length
            },
            body: bodyBuffer
        });

        assert.equal(res.status, 201);
        assert.equal(res.body.success, true);
        assert.ok(res.body.evidencia_id);

        // Verificar en base de datos
        const [evs] = await pool.query(
            "SELECT * FROM evidencias WHERE trabajo_id = ?",
            [testTrabajoId]
        );
        assert.equal(evs.length, 1);
        assert.equal(evs[0].tipo_evidencia, "MEDIDOR");

        const [tr] = await pool.query(
            "SELECT evidencia_fotografica FROM trabajos WHERE id = ?",
            [testTrabajoId]
        );
        assert.equal(Number(tr[0].evidencia_fotografica), 1);
    });
});
