const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { mkdtemp } = require("node:fs/promises");
const http = require("node:http");
const { join, resolve } = require("node:path");
const { tmpdir } = require("node:os");
const { performance } = require("node:perf_hooks");
const mysql = require("mysql2/promise");
const XLSX = require("xlsx");
const bcrypt = require("bcryptjs");

const { instalarEsquema } = require("../init-db");
const { crearUsuario } = require("../src/services/usuarios.service");
const runId = randomUUID().slice(0, 8);
const configuracion = { host: "127.0.0.1", port: Number(process.env.MYSQL_TEST_PORT), user: "root", password: "" };
const normalizar = directorio => resolve(directorio).replaceAll("\\", "/").toLowerCase();

async function instanciaDescartable() {
    const esperado = process.env.MYSQL_TEST_DATADIR;
    if (!esperado || !Number.isInteger(configuracion.port) || configuracion.port < 1024 || configuracion.port === 3306) {
        throw new Error("Define MYSQL_TEST_PORT y MYSQL_TEST_DATADIR de una instancia local descartable.");
    }
    if (!normalizar(esperado).startsWith(normalizar(tmpdir()) + "/")) throw new Error("Usa un directorio temporal para MySQL.");
    const connection = await mysql.createConnection(configuracion);
    try {
        const [[datos]] = await connection.query("SELECT @@datadir AS dir, @@port AS puerto, @@bind_address AS bind, VERSION() AS version");
        assert.equal(normalizar(datos.dir), normalizar(esperado));
        assert.equal(datos.bind, "127.0.0.1");
        assert.equal(datos.puerto, configuracion.port);
        console.log("MySQL descartable", datos.version, datos.bind, datos.puerto, datos.dir);
        return connection;
    } catch (error) {
        await connection.end();
        throw error;
    }
}

async function esquema(connection, tipo) {
    const nombre = "estabilizacion_" + tipo + "_" + runId;
    await connection.query("CREATE DATABASE " + nombre);
    await connection.changeUser({ database: nombre });
    return nombre;
}

async function probarMigracion(connection) {
    const legado = await esquema(connection, "legado");
    await connection.query("CREATE TABLE cuadrillas (id INT AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(100) NOT NULL, codigo VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    await connection.query("CREATE TABLE usuarios (id INT AUTO_INCREMENT PRIMARY KEY, nombre VARCHAR(100) NOT NULL, email VARCHAR(100) NOT NULL UNIQUE, password VARCHAR(255) NOT NULL, rol VARCHAR(50), created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    await connection.execute("INSERT INTO usuarios (nombre,email,password,rol) VALUES (?,?,?,?)", ["Histórico", "anterior@example.invalid", "fixture no utilizable", "admin"]);
    await connection.query("INSERT INTO cuadrillas (nombre) VALUES ('Cuadrilla histórica')");
    await instalarEsquema(connection);
    await instalarEsquema(connection);
    const [[anterior]] = await connection.query("SELECT nombre, email, nombre_usuario, password_hash, activo FROM usuarios WHERE id = 1");
    assert.deepEqual(anterior, { nombre: "Histórico", email: "anterior@example.invalid", nombre_usuario: null, password_hash: null, activo: 0 });
    const [[cuadrilla]] = await connection.query("SELECT nombre, activa FROM cuadrillas WHERE id = 1");
    assert.deepEqual(cuadrilla, { nombre: "Cuadrilla histórica", activa: 1 });
    await crearUsuario(connection, { nombre: "admin-sintetico", hash: await bcrypt.hash("fixture-local", 4), rol: "ADMIN", trabajadorId: null, activo: true });
    console.log("Migración heredada OK", legado);
}

async function servidor(nombre) {
    Object.assign(process.env, { DB_HOST: configuracion.host, DB_PORT: String(configuracion.port), DB_USER: configuracion.user,
        DB_PASSWORD: "", DB_NAME: nombre, DB_SSL: "false", JWT_SECRET: randomUUID(), JWT_EXPIRES_IN: "8h",
        TRUST_PROXY_HOPS: "0", UPLOADS_DIR: await mkdtemp(join(tmpdir(), "estabilizacion-evidencias-")) });
    for (const path of ["../src/app", "../src/config/database", "../src/services/sesiones.service"]) {
        // Se usa un solo esquema por proceso para conservar la conexión que comparten las rutas.
        assert.ok(!require.cache[require.resolve(path)], "Usa una ejecución por esquema");
    }
    const app = require("../src/app");
    const pool = require("../src/config/database");
    const server = http.createServer(app);
    await new Promise((ok, fail) => {
        server.once("error", fail);
        server.listen(0, "127.0.0.1", ok);
    });
    return { server, pool, url: "http://127.0.0.1:" + server.address().port };
}

async function autenticar(url, usuario) {
    const respuesta = await fetch(url + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre_usuario: usuario, password: "fixture-local" }) });
    assert.equal(respuesta.status, 200, await respuesta.clone().text());
    const { token } = await respuesta.json();
    return token;
}

function pedir(url, ruta, token, options = {}) {
    return fetch(url + "/api" + ruta, { ...options, headers: { Authorization: "Bearer " + token, ...options.headers } });
}

async function concursar(connection, url, admin, terreno) {
    const [trabajo] = await connection.execute("INSERT INTO trabajos (cuenta_contrato, aviso, tipo, medidor, cuadrilla_id) VALUES (?,?,?,?,?)",
        ["CC-FIXTURE", "A-FIXTURE", "LECTURA", "M-ANTERIOR", 1]);
    const ruta = "/trabajos/" + trabajo.insertId + "/cierre";
    const evento = randomUUID();
    function enviar() {
        const body = new FormData();
        body.append("foto", new Blob([Buffer.from("ffd8ffdbffd9", "hex")], { type: "image/jpeg" }), "medidor.jpg");
        body.append("payload", JSON.stringify({ client_event_id: evento, gps_lat: -33, gps_lng: -70, medidor_detectado: "M-NUEVO" }));
        return pedir(url, ruta, terreno, { method: "POST", body });
    }
    const cierres = await Promise.all([enviar(), enviar()]);
    assert.deepEqual(cierres.map(r => r.status), [200, 200]);
    const cuerpos = await Promise.all(cierres.map(r => r.json()));
    assert.deepEqual(cuerpos.map(r => r.idempotente).sort(), [false, true]);
    assert.equal(cuerpos[0].foto_url, cuerpos[1].foto_url);
    assert.ok(cuerpos.every(r => r.client_event_id === evento));
    assert.equal((await pedir(url, "/evidencias/" + cuerpos[0].foto_url, terreno)).status, 200);
    const [[{ lecturas }]] = await connection.execute("SELECT COUNT(*) AS lecturas FROM lecturas_ocr WHERE client_event_id = ?", [evento]);
    assert.equal(lecturas, 1);
    const [[alerta]] = await connection.execute("SELECT id FROM alertas_discrepancia WHERE trabajo_id = ?", [trabajo.insertId]);
    const resolver = () => pedir(url, "/alertas/" + alerta.id + "/resolver", admin, { method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion: "APROBAR_MEDIDOR" }) });
    const resueltas = await Promise.all([resolver(), resolver()]);
    assert.deepEqual(resueltas.map(r => r.status).sort(), [200, 409]);
    const [[{ resueltas: total }]] = await connection.execute("SELECT COUNT(*) AS resueltas FROM historial_cambios WHERE alerta_id = ?", [alerta.id]);
    assert.ok(total > 0);
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet([{ Aviso: "A-FIXTURE", "Id Servicio": "CC-FIXTURE",
        "Fecha Lectura": "2026-11-01", "Clave Lect.": "", Medidor: "MED-EXCEL" }]), "Datos");
    const reimportacion = await importar(url, admin, XLSX.write(libro, { type: "buffer", bookType: "xlsx" }), "preview");
    const body = await reimportacion.json();
    assert.ok(reimportacion.ok, JSON.stringify(body));
    assert.equal(body.resumen.protegidos, 1);
    const [[posterior]] = await connection.execute("SELECT origen_cierre, resultado, medidor FROM trabajos WHERE id = ?", [trabajo.insertId]);
    assert.deepEqual(posterior, { origen_cierre: "ANDROID", resultado: "COMPLETADO", medidor: "M-NUEVO" });
    console.log("Concurrencia y reimportación protegida MySQL OK", {
        cierres: cierres.map(r => r.status), resolucionAlerta: resueltas.map(r => r.status), protegidos: body.resumen.protegidos
    });
}

function excel(total, inicio = 0) {
    const filas = Array.from({ length: total }, (_, indice) => {
        const i = indice + inicio;
        return { Aviso: "AVI-" + i, "Id Servicio": "CC-" + i, "Fecha Lectura": "2026-11-" + (1 + i % 28),
            "Hora Lectura": "09:30", "Clave Lect.": i % 3 ? "LECTURA EFECTIVA" : "CASA CERRADA",
            "Cod Lector": "T-" + i % 12, Medidor: "MED-" + i, Direccion: "Av. Sintética " + i % 4000, Localidad: "Comuna " + i % 9 };
    });
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas), "Datos");
    return XLSX.write(libro, { type: "buffer", bookType: "xlsx", compression: true });
}

async function importar(url, token, buffer, ruta) {
    const body = new FormData();
    body.append("tipo", "LECTURA");
    body.append("archivo", new Blob([buffer]), "sintetica.xlsx");
    return pedir(url, "/importaciones/" + ruta, token, { method: "POST", body });
}

async function medir(connection, pool, url, admin, total, soloConsulta) {
    const buffer = soloConsulta ? null : excel(total);
    for (const ruta of buffer ? ["validar", "preview"] : []) {
        const inicio = performance.now();
        const r = await importar(url, admin, buffer, ruta);
        const body = await r.json();
        assert.ok(r.ok, JSON.stringify(body));
        console.log(ruta, total, "filas", (performance.now() - inicio).toFixed(1), "ms", buffer.length, "bytes");
    }
    const [[conteo]] = await connection.query("SELECT COUNT(*) AS total FROM trabajos");
    assert.equal(conteo.total, total);
    if (!soloConsulta) await connection.query("ANALYZE TABLE trabajos, lecturas_ocr");
    const casos = { listado: "", aviso: "&busqueda=AVI-" + (total - 1), cuenta: "&busqueda=CC-" + (total - 1),
        direccion: "&busqueda=Av.%20Sint%C3%A9tica%2042", filtros: "&fecha_desde=2026-11-01&fecha_hasta=2026-11-12&cuadrilla=Turno%201",
        pagina: "&offset=" + Math.floor(total * 0.8), exportacion: null };
    for (const [caso, query] of Object.entries(casos)) {
        const consultas = [];
        const original = pool.query;
        pool.query = async function(sql, params) {
            const inicio = performance.now();
            const respuesta = await original.call(this, sql, params);
            consultas.push({ sql, params, ms: performance.now() - inicio });
            return respuesta;
        };
        const ruta = caso === "exportacion" ? "/trabajos/exportar?fecha_desde=2026-11-01&fecha_hasta=2026-11-30&tipo=LECTURA" :
            "/trabajos?limit=50" + query;
        const muestras = [];
        try {
            for (let i = 0; i < 6; i++) {
                const inicio = performance.now();
                const respuesta = await pedir(url, ruta, admin);
                assert.equal(respuesta.status, 200, respuesta.ok ? "" : (await respuesta.text()).slice(0, 500));
                await respuesta.arrayBuffer();
                muestras.push(performance.now() - inicio);
            }
        } finally { pool.query = original; }
        const mediana = valores => valores.sort((a, b) => a - b)[Math.floor(valores.length / 2)]?.toFixed(1);
        const conteos = consultas.filter(q => /AS total|SUM\(CASE/.test(q.sql));
        console.log(JSON.stringify({ total, caso, httpMs: mediana(muestras.slice(1)), conteosMs: mediana(conteos.map(q => q.ms)) }));
        const ejemplo = consultas.find(q => q.sql.includes("ORDER BY") && q.sql.includes("FROM trabajos"));
        if (ejemplo) {
            const [plan] = await connection.query("EXPLAIN FORMAT=TRADITIONAL " + ejemplo.sql, ejemplo.params);
            console.log("EXPLAIN", caso, JSON.stringify(plan.map(r => ({ tabla: r.table, tipo: r.type, clave: r.key, filas: r.rows, extra: r.Extra }))));
        }
    }
}

async function main() {
    const connection = await instanciaDescartable();
    const total = Number(process.argv[2] || 0);
    assert.ok([0, 1000, 10000, 50000].includes(total));
    let runtime;
    try {
        if (!total) await probarMigracion(connection);
        const existente = process.env.MYSQL_TEST_SCHEMA;
        if (existente) {
            assert.ok(total && new RegExp("^estabilizacion_medir" + total + "_[0-9a-f]{8}$").test(existente));
            await connection.changeUser({ database: existente });
            runtime = await servidor(existente);
            return await medir(connection, runtime.pool, runtime.url, await autenticar(runtime.url, "admin"), total, true);
        }
        const base = await esquema(connection, total ? "medir" + total : "nueva");
        await instalarEsquema(connection);
        const [[{ usuarios }]] = await connection.query("SELECT COUNT(*) AS usuarios FROM usuarios");
        assert.equal(usuarios, 0);
        await instalarEsquema(connection);
        const hash = await bcrypt.hash("fixture-local", 4);
        for (let i = 0; i < 4; i++) await connection.execute("INSERT INTO cuadrillas (nombre, codigo) VALUES (?, ?)", ["Turno " + i, "T" + i]);
        for (let i = 0; i < 12; i++) await connection.execute("INSERT INTO trabajadores (nombre, rut, cuadrilla_id) VALUES (?,?,?)",
            ["Trabajador " + i, "T-" + i, i % 4 + 1]);
        await crearUsuario(connection, { nombre: "admin", hash, rol: "ADMIN", trabajadorId: null, activo: true });
        await crearUsuario(connection, { nombre: "terreno", hash, rol: "TRABAJADOR", trabajadorId: 1, activo: true });
        runtime = await servidor(base);
        const admin = await autenticar(runtime.url, "admin");
        console.log("Instalación y autenticación OK", base);
        if (total) await medir(connection, runtime.pool, runtime.url, admin, total);
        else await concursar(connection, runtime.url, admin, await autenticar(runtime.url, "terreno"));
    } finally {
        if (runtime) {
            await new Promise(ok => runtime.server.close(ok));
            await runtime.pool.end();
        }
        await connection.end();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
