const { describe, it, beforeEach, afterEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const jwt = require("../test-support/sesion");

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret";

const pool = require("../src/config/database");
const app = require("../src/app");

function crearTokenTrabajador({ id = 10, trabajador_id = 7, cuadrilla_id = 3 } = {}) {
    return jwt.sign(
        { id, rol: "TRABAJADOR", cuadrilla_id, trabajador_id },
        process.env.JWT_SECRET
    );
}

function crearJpegFake() {
    return Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0xff, 0xd9]);
}

async function enviarCierre({ baseUrl, token, trabajoId, campos = {}, incluirFoto = true }) {
    const form = new FormData();
    for (const [k, v] of Object.entries(campos)) {
        if (v !== undefined && v !== null) {
            form.append(k, String(v));
        }
    }
    if (incluirFoto) {
        form.append("foto", new Blob([crearJpegFake()], { type: "image/jpeg" }), "medidor.jpg");
    }

    const response = await fetch(`${baseUrl}/api/trabajos/${trabajoId}/cierre`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        },
        body: form
    });
    const body = await response.json();
    return { status: response.status, body };
}

describe("POST /api/trabajos/:id/cierre y GET /api/evidencias", () => {
    let server;
    let baseUrl;
    let originalGetConnection;
    let originalQuery;
    let originalExecute;
    let originalUploadsDir;
    let tempUploadsDir;
    let queries;

    beforeEach(async () => {
        queries = [];
        originalGetConnection = pool.getConnection;
        originalQuery = pool.query;
        originalExecute = pool.execute;
        originalUploadsDir = process.env.UPLOADS_DIR;
        tempUploadsDir = fs.mkdtempSync(path.join(os.tmpdir(), ".evidencias-test-"));
        process.env.UPLOADS_DIR = tempUploadsDir;

        server = http.createServer(app);
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
    });

    afterEach(async () => {
        pool.getConnection = originalGetConnection;
        pool.query = originalQuery;
        pool.execute = originalExecute;
        if (originalUploadsDir === undefined) {
            delete process.env.UPLOADS_DIR;
        } else {
            process.env.UPLOADS_DIR = originalUploadsDir;
        }
        fs.rmSync(tempUploadsDir, { recursive: true, force: true });
        await new Promise((resolve) => server.close(resolve));
    });

    function instalarFakeCierrePool({
        trabajoRow = {
            id: 101,
            tipo: "LECTURA",
            medidor: "MED-100",
            accion: "PENDIENTE",
            resultado: "PENDIENTE",
            trabajador_id: 5,
            cuadrilla_id: 3,
            observacion: null
        },
        lecturaExistente = null
    } = {}) {
        const fakeConn = {
            beginTransaction: async () => {},
            commit: async () => {},
            rollback: async () => {},
            release: () => {},
            execute: async (sql, params = []) => {
                queries.push({ sql, params });

                if (sql.includes("FROM trabajos") && sql.includes("WHERE id = ?")) {
                    return [trabajoRow ? [trabajoRow] : []];
                }
                if (sql.includes("FROM lecturas_ocr") && sql.includes("WHERE client_event_id = ?")) {
                    return [lecturaExistente ? [lecturaExistente] : []];
                }
                if (sql.includes("INSERT INTO lecturas_ocr")) {
                    return [{ insertId: 501 }];
                }
                if (sql.includes("INSERT INTO alertas_discrepancia")) {
                    return [{ insertId: 801 }];
                }
                if (sql.includes("UPDATE trabajos")) {
                    return [{ affectedRows: 1 }];
                }
                return [{ insertId: 1, affectedRows: 1 }];
            }
        };

        pool.getConnection = async () => fakeConn;
    }

    it("rechaza un Cierre fuera de la ruta y la Cuadrilla autenticada", async () => {
        instalarFakeCierrePool();
        const res = await enviarCierre({
            baseUrl, token: crearTokenTrabajador({ cuadrilla_id: 9 }), trabajoId: 101,
            campos: { client_event_id: "fuera-de-alcance", gps_lat: -33, gps_lng: -70 }
        });
        assert.equal(res.status, 403);
        assert.ok(queries.some(q => q.sql.includes("FOR UPDATE")));
        assert.ok(!queries.some(q => q.sql.includes("INSERT")));
        assert.deepEqual(fs.readdirSync(tempUploadsDir), []);
    });

    it("rechaza reutilizar el mismo evento en otro Trabajo", async () => {
        instalarFakeCierrePool({ lecturaExistente: { id: 501, trabajo_id: 102, foto_url: "ruta-nunca-devuelta.jpg" } });
        const res = await enviarCierre({
            baseUrl, token: crearTokenTrabajador(), trabajoId: 101,
            campos: { client_event_id: "otro-trabajo", gps_lat: -33, gps_lng: -70 }
        });
        assert.equal(res.status, 409);
        assert.equal(res.body.foto_url, undefined);
        assert.ok(!queries.some(q => q.sql.includes("INSERT")));
    });

    it("cierra trabajo exitosamente, guarda foto en UPLOADS_DIR/YYYYMM, inserta lecturas_ocr y actualiza trabajos con origen_cierre ANDROID", async () => {
        instalarFakeCierrePool();
        const token = crearTokenTrabajador({ id: 10, trabajador_id: 7, cuadrilla_id: 3 });

        const res = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 101,
            campos: {
                client_event_id: "evt-uuid-001",
                cerrado_en: "2026-11-28T14:30:00Z",
                gps_lat: -33.4489,
                gps_lng: -70.6693,
                indice_consumo: "01245",
                indice_ocr_sugerido: "01244",
                medidor_detectado: "MED-100",
                numero_sello: "SELLO-99",
                accion: "LECTURA EFECTIVA",
                resultado: "COMPLETADO"
            }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.equal(res.body.idempotente, false);
        assert.equal(res.body.client_event_id, "evt-uuid-001");
        assert.match(res.body.foto_url, /^202611\/.+\.jpg$/);

        const rutaFoto = path.join(tempUploadsDir, res.body.foto_url);
        assert.equal(fs.existsSync(rutaFoto), true);

        const insertLectura = queries.find((q) => q.sql.includes("INSERT INTO lecturas_ocr"));
        assert.ok(insertLectura, "Debe insertar en lecturas_ocr");
        assert.ok(insertLectura.params.includes("evt-uuid-001"));
        assert.ok(insertLectura.params.includes("01245"));
        assert.ok(insertLectura.params.includes("01244"));
        assert.ok(insertLectura.params.includes(res.body.foto_url));
        assert.ok(insertLectura.params.includes(7), "Debe registrar trabajador_id del ejecutor");

        const updateTrabajo = queries.find((q) => q.sql.includes("UPDATE trabajos"));
        assert.ok(updateTrabajo, "Debe actualizar trabajos");
        assert.match(updateTrabajo.sql, /origen_cierre\s*=\s*'ANDROID'/i);
        assert.ok(updateTrabajo.params.includes(7), "Debe actualizar trabajador_id al ejecutor real");
        assert.ok(updateTrabajo.params.includes("COMPLETADO"));
        assert.ok(updateTrabajo.params.includes("SELLO-99"));

        const insertAlerta = queries.find((q) => q.sql.includes("INSERT INTO alertas_discrepancia"));
        assert.equal(insertAlerta, undefined, "No debe crear alerta si el medidor coincide");
    });

    it("es idempotente por client_event_id: reintento devuelve 200 OK sin duplicar filas ni archivos", async () => {
        instalarFakeCierrePool({
            lecturaExistente: { id: 501, trabajo_id: 101, usuario_id: 10, foto_url: "202611/trabajo-101-prev.jpg" }
        });
        const token = crearTokenTrabajador();
        const carpeta = path.join(tempUploadsDir, "202611");
        fs.mkdirSync(carpeta);
        fs.writeFileSync(path.join(carpeta, "trabajo-101-prev.jpg"), crearJpegFake());

        const res = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 101,
            campos: {
                client_event_id: "evt-uuid-dup",
                cerrado_en: "2026-11-28T14:30:00Z",
                gps_lat: -33.4489,
                gps_lng: -70.6693,
                indice_consumo: "01245",
                accion: "LECTURA EFECTIVA",
                resultado: "COMPLETADO"
            }
        });

        assert.equal(res.status, 200);
        assert.equal(res.body.success, true);
        assert.equal(res.body.idempotente, true);
        assert.equal(res.body.client_event_id, "evt-uuid-dup");
        assert.equal(res.body.foto_url, "202611/trabajo-101-prev.jpg");

        const insertLectura = queries.find((q) => q.sql.includes("INSERT INTO lecturas_ocr"));
        assert.equal(insertLectura, undefined, "No debe insertar lectura duplicada");
        const updateTrabajo = queries.find((q) => q.sql.includes("UPDATE trabajos"));
        assert.equal(updateTrabajo, undefined, "No debe volver a actualizar trabajos");

        const archivosGuardados = fs.readdirSync(tempUploadsDir, { recursive: true });
        assert.equal(archivosGuardados.filter(nombre => nombre.endsWith(".jpg")).length, 1, "No debe guardar archivo duplicado en disco");
    });

    it("un reintento sin Evidencia legible devuelve 503 y carece de confirmación", async () => {
        instalarFakeCierrePool({ lecturaExistente: { id: 501, trabajo_id: 101, usuario_id: 10, foto_url: "202611/ausente.jpg" } });
        const res = await enviarCierre({ baseUrl, token: crearTokenTrabajador(), trabajoId: 101,
            campos: { client_event_id: "evt-sin-archivo", gps_lat: -33, gps_lng: -70 } });
        assert.equal(res.status, 503);
        assert.equal(res.body.client_event_id, undefined);
        assert.ok(!queries.some(q => q.sql.includes("INSERT")));
    });

    it("un evento del mismo Trabajo con otra cuenta o sin titular verificado no revela Evidencia", async () => {
        for (const propietario of [null, 11]) {
            instalarFakeCierrePool({ lecturaExistente: { id: 501, trabajo_id: 101, usuario_id: propietario, foto_url: "previa.jpg" } });
            const result = await enviarCierre({ baseUrl, token: crearTokenTrabajador(), trabajoId: 101,
                campos: { client_event_id: "evento-reservado", gps_lat: -33, gps_lng: -70 } });
            assert.equal(result.status, 409);
            assert.equal(result.body.foto_url, undefined);
        }
    });

    it("rechaza con 400 cuando falta la foto o faltan coordenadas GPS", async () => {
        instalarFakeCierrePool();
        const token = crearTokenTrabajador();

        const sinFoto = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 101,
            incluirFoto: false,
            campos: {
                client_event_id: "evt-sin-foto",
                gps_lat: -33.4489,
                gps_lng: -70.6693
            }
        });
        assert.equal(sinFoto.status, 400);
        assert.equal(sinFoto.body.success, false);

        const sinGps = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 101,
            incluirFoto: true,
            campos: {
                client_event_id: "evt-sin-gps"
            }
        });
        assert.equal(sinGps.status, 400);
        assert.equal(sinGps.body.success, false);
    });

    it("crea alerta MEDIDOR_DISCREPANTE y MEDIDOR_NUEVO sin sobrescribir trabajos.medidor", async () => {
        const token = crearTokenTrabajador();

        // Caso 1: medidor_detectado difiere del registrado
        instalarFakeCierrePool({
            trabajoRow: {
                id: 101,
                tipo: "LECTURA",
                medidor: "MED-100",
                accion: "PENDIENTE",
                resultado: "PENDIENTE",
                trabajador_id: 7,
                cuadrilla_id: 3,
                observacion: null
            }
        });

        const resDiscrepante = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 101,
            campos: {
                client_event_id: "evt-med-diff",
                cerrado_en: "2026-11-28T14:30:00Z",
                gps_lat: -33.4489,
                gps_lng: -70.6693,
                medidor_detectado: "MED-999",
                accion: "LECTURA EFECTIVA",
                resultado: "COMPLETADO"
            }
        });
        assert.equal(resDiscrepante.status, 200);
        assert.equal(resDiscrepante.body.alerta_creada, "MEDIDOR_DISCREPANTE");

        const alertaDiff = queries.find((q) => q.sql.includes("INSERT INTO alertas_discrepancia"));
        assert.ok(alertaDiff);
        assert.match(alertaDiff.sql, /MEDIDOR_DISCREPANTE/);
        assert.ok(alertaDiff.params.includes("MED-100"));
        assert.ok(alertaDiff.params.includes("MED-999"));

        const updateDiff = queries.find((q) => q.sql.includes("UPDATE trabajos"));
        assert.equal(updateDiff.sql.includes("medidor ="), false, "No debe sobrescribir trabajos.medidor");

        // Caso 2: medidor_detectado completa un medidor vacío
        queries = [];
        instalarFakeCierrePool({
            trabajoRow: {
                id: 102,
                tipo: "LECTURA",
                medidor: "",
                accion: "PENDIENTE",
                resultado: "PENDIENTE",
                trabajador_id: 7,
                cuadrilla_id: 3,
                observacion: null
            }
        });

        const resNuevo = await enviarCierre({
            baseUrl,
            token,
            trabajoId: 102,
            campos: {
                client_event_id: "evt-med-nuevo",
                cerrado_en: "2026-11-28T14:30:00Z",
                gps_lat: -33.4489,
                gps_lng: -70.6693,
                medidor_detectado: "MED-NEW-1",
                accion: "LECTURA EFECTIVA",
                resultado: "COMPLETADO"
            }
        });
        assert.equal(resNuevo.status, 200);
        assert.equal(resNuevo.body.alerta_creada, "MEDIDOR_NUEVO");

        const alertaNuevo = queries.find((q) => q.sql.includes("INSERT INTO alertas_discrepancia"));
        assert.ok(alertaNuevo);
        assert.match(alertaNuevo.sql, /MEDIDOR_NUEVO/);
        assert.ok(alertaNuevo.params.includes("MED-NEW-1"));
    });

    it("sirve Evidencias registradas al alcance del usuario y bloquea rutas ajenas", async () => {
        const periodoDir = path.join(tempUploadsDir, "202611");
        fs.mkdirSync(periodoDir, { recursive: true });
        const jpegBytes = crearJpegFake();
        fs.writeFileSync(path.join(periodoDir, "evidencia-1.jpg"), jpegBytes);
        fs.writeFileSync(path.join(periodoDir, "huerfana.jpg"), jpegBytes);
        pool.execute = async (sql, params) => {
            assert.match(sql, /FROM lecturas_ocr lo JOIN trabajos t/);
            return [params[0] === "202611/evidencia-1.jpg" ? [{ trabajador_id: 7, cuadrilla_id: 3 }] : []];
        };

        // Sin token -> 401
        const sinToken = await fetch(`${baseUrl}/api/evidencias/202611/evidencia-1.jpg`);
        assert.equal(sinToken.status, 401);

        const token = crearTokenTrabajador();

        // Con token válido -> 200 y bytes JPEG
        const conToken = await fetch(`${baseUrl}/api/evidencias/202611/evidencia-1.jpg`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(conToken.status, 200);
        const buf = Buffer.from(await conToken.arrayBuffer());
        assert.deepEqual(buf, jpegBytes);

        assert.equal(conToken.headers.get("cache-control"), "private, no-store");
        const pedir = (ruta, token) => fetch(baseUrl + "/api/evidencias/202611/" + ruta, {
            headers: { Authorization: "Bearer " + token }
        });
        assert.equal((await pedir("evidencia-1.jpg", crearTokenTrabajador({ id: 11, trabajador_id: 8, cuadrilla_id: 4 }))).status, 404);
        assert.equal((await pedir("evidencia-1.jpg", crearTokenTrabajador({ id: 12, trabajador_id: 8, cuadrilla_id: 3 }))).status, 200);
        assert.equal((await pedir("evidencia-1.jpg", jwt.sign({ id: 13, rol: "OFICINA" }, process.env.JWT_SECRET))).status, 200);
        assert.equal((await pedir("evidencia-1.jpg", jwt.sign({ id: 14, rol: "CONTADOR" }, process.env.JWT_SECRET))).status, 404);
        assert.equal((await pedir("huerfana.jpg", token)).status, 404);

        // La ruta debe mantenerse dentro del directorio de Evidencias.
        const traversal = await fetch(`${baseUrl}/api/evidencias/202611/..%2F..%2Fpackage.json`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        assert.equal(traversal.status, 400);
    });

    it("lista trabajos de Mi Ruta (propios o sin asignar de su cuadrilla) y Apoyo a Cuadrilla (compañeros) para Trabajador", async () => {
        const sqlCapturadas = [];
        pool.query = async (sql, params = []) => {
            sqlCapturadas.push({ sql, params });
            if (sql.includes("SUM(CASE WHEN")) {
                return [[{ pendientes: 3, corte: 0, reposicion: 0, fallidas: 0 }]];
            }
            if (sql.includes("COUNT(*) AS total")) {
                return [[{ total: 3 }]];
            }
            return [[
                { id: 1, trabajador_id: 7, cuadrilla_id: 3, resultado: "PENDIENTE" },
                { id: 2, trabajador_id: null, cuadrilla_id: 3, resultado: "PENDIENTE" },
                { id: 3, trabajador_id: 9, cuadrilla_id: 3, resultado: "PENDIENTE" }
            ]];
        };

        const token = crearTokenTrabajador({ id: 10, trabajador_id: 7, cuadrilla_id: 3 });
        const response = await fetch(`${baseUrl}/api/trabajos`, {
            headers: { Authorization: `Bearer ${token}` }
        });
        const body = await response.json();

        assert.equal(response.status, 200);
        assert.equal(body.success, true);
        assert.equal(body.data.length, 3);

        const consultaPrincipal = sqlCapturadas.find((q) => q.sql.includes("ORDER BY t.fecha DESC"));
        assert.ok(consultaPrincipal);
        assert.match(consultaPrincipal.sql, /t\.trabajador_id\s*=\s*\?\s*OR\s*t\.cuadrilla_id\s*=\s*\?/i);
        assert.deepEqual(consultaPrincipal.params.slice(0, 2), [7, 3]);

        assert.equal(body.data[0].es_mi_ruta, true);
        assert.equal(body.data[1].es_mi_ruta, true);
        assert.equal(body.data[2].es_mi_ruta, false);
    });

    it("GET /api/trabajos filtra por tipo cuando se envía el parámetro tipo y rechaza tipos inválidos", async () => {
        const sqlCapturadas = [];
        pool.query = async (sql, params = []) => {
            sqlCapturadas.push({ sql, params });
            if (sql.includes("SUM(CASE WHEN")) {
                return [[{ pendientes: 1, corte: 0, reposicion: 0, fallidas: 0 }]];
            }
            if (sql.includes("COUNT(*) AS total")) {
                return [[{ total: 1 }]];
            }
            return [[{ id: 10, tipo: "CORTE", resultado: "PENDIENTE" }]];
        };

        const adminToken = jwt.sign(
            { id: 1, rol: "ADMIN", trabajador_id: null, cuadrilla_id: null },
            process.env.JWT_SECRET
        );

        const resOk = await fetch(`${baseUrl}/api/trabajos?tipo=corte`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        const bodyOk = await resOk.json();

        assert.equal(resOk.status, 200);
        assert.equal(bodyOk.success, true);

        const consultaPrincipal = sqlCapturadas.find((q) => q.sql.includes("ORDER BY t.fecha DESC"));
        assert.ok(consultaPrincipal);
        assert.match(consultaPrincipal.sql, /AND t\.tipo = \?/);
        assert.ok(consultaPrincipal.params.includes("CORTE"));

        const resInvalido = await fetch(`${baseUrl}/api/trabajos?tipo=INVALIDO`, {
            headers: { Authorization: `Bearer ${adminToken}` }
        });
        assert.equal(resInvalido.status, 400);
    });
});
