
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const { instalarEsquema } = require("../init-db");

const host = "127.0.0.1";
const dbName = "ditecsa_capstone_demo";
const cuentas = {
    "demo.admin": ["ADMIN", null],
    "demo.terreno": ["TRABAJADOR", 1],
    "demo.terreno2": ["TRABAJADOR", 2],
    "demo.oficina": ["OFICINA", null],
    "demo.contador": ["CONTADOR", null]
};
const root = path.resolve(__dirname, "../..");
const capstoneRoot = path.join(root, ".demo-capstone");
const profilePattern = /^[a-z][a-z0-9-]{0,30}$/;
const secreto = () => randomBytes(18).toString("base64url");
const normalizar = p => path.resolve(p).toLowerCase();
const assertPort = p => assert.ok(Number.isInteger(p) && p >= 1024 && p <= 65535 && p !== 3306);

function ubicaciones(perfil) {
    assert.ok(profilePattern.test(perfil), "Perfil de demo inválido");
    const dir = path.join(capstoneRoot, perfil);
    return {
        dir, configFile: path.join(dir, "config.privado.json"),
        ready: path.join(dir, "semilla-lista.json"), datadir: path.join(dir, "mysql"),
        uploads: path.join(dir, "evidencias"), output: path.join(dir, "artefactos")
    };
}

async function configurar(loc, appPort, dbPort) {
    assertPort(appPort);
    assertPort(dbPort);
    assert.notEqual(appPort, dbPort);
    await fs.mkdir(loc.dir, { recursive: true });
    try {
        await fs.writeFile(loc.configFile, JSON.stringify({
            entorno: dbName, appPort, dbPort, dbPassword: secreto(), jwt: secreto(),
            cuentas: Object.fromEntries(Object.keys(cuentas).map(usuario => [usuario, secreto()]))
        }, null, 2) + "\n", { flag: "wx" });
    } catch (e) {
        if (e.code !== "EEXIST") throw e;
    }
    const config = await leerConfig(loc);
    assert.equal(config.appPort, appPort, "El perfil ya tiene otro puerto de aplicación");
    assert.equal(config.dbPort, dbPort, "El perfil ya tiene otro puerto MySQL");
}

async function leerConfig(loc) {
    const config = JSON.parse(await fs.readFile(loc.configFile, "utf8"));
    assert.equal(config.entorno, dbName);
    assertPort(config.appPort);
    assertPort(config.dbPort);
    assert.notEqual(config.appPort, config.dbPort);
    return config;
}

async function baseVerificada(loc, config, inicializar = false) {
    const opciones = { host, port: config.dbPort, user: "root", connectTimeout: 1500 };
    let db;
    let necesitaClave = false;
    try {
        db = await mysql.createConnection({ ...opciones, password: config.dbPassword });
    } catch (e) {
        if (!inicializar || e.code !== "ER_ACCESS_DENIED_ERROR") throw e;
        db = await mysql.createConnection({ ...opciones, password: "" });
        necesitaClave = true;
    }
    try {
        const [[identidad]] = await db.query("SELECT @@port AS puerto, @@datadir AS directorio, @@bind_address AS bind, VERSION() AS version");
        assert.equal(identidad.puerto, config.dbPort);
        assert.equal(normalizar(identidad.directorio), normalizar(loc.datadir), "MySQL ajeno al perfil; se cancela");
        assert.equal(identidad.bind, host, "La instancia debe escuchar sólo en loopback");
        if (necesitaClave) await db.query("ALTER USER 'root'@'localhost' IDENTIFIED BY ?", [config.dbPassword]);
        return { db, identidad };
    } catch (e) {
        await db.end().catch(() => {});
        throw e;
    }
}

async function archivos(loc, fecha) {
    await fs.mkdir(loc.output, { recursive: true });
    const comun = { "Fecha Lectura": fecha, "Hora Lectura": "09:30", Localidad: "Comuna Demo", "Clave Lect.": "" };
    const filas = [
        { ...comun, Aviso: "D-LECT-DESPACHO", "Id Servicio": "CC-7001", Medidor: "M-EXCEL-7001", Direccion: "Avenida Demo 701" },
        { ...comun, Aviso: "D-LECT-VALIDA-02", "Id Servicio": "CC-7002", Medidor: "M-EXCEL-7002", Direccion: "Avenida Demo 702", "Clave Lect.": "CASA CERRADA" },
        { ...comun, Aviso: "D-LECT-RECHAZADA", "Id Servicio": "", Direccion: "Fila sin Cuenta Contrato" }
    ];
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, XLSX.utils.json_to_sheet(filas), "LECTURA");
    XLSX.writeFile(libro, path.join(loc.output, "lecturas-ditecsa-demo.xlsx"), { compression: true });
}

async function preparar(loc, config) {
    const { db } = await baseVerificada(loc, config, true);
    const fecha = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Santiago" }).format(new Date());
    try {
        await db.query("CREATE DATABASE IF NOT EXISTS " + dbName + " CHARACTER SET utf8mb4");
        await db.changeUser({ database: dbName, password: config.dbPassword });
        await instalarEsquema(db);
        const [[{ total }]] = await db.query("SELECT COUNT(*) AS total FROM usuarios");
        if (total === 0) {
            await db.beginTransaction();
            try {
                await db.query("INSERT INTO cuadrillas (id, nombre, codigo) VALUES ?", [
                    [[1, "Norte Demo", "N-DEMO"], [2, "Sur Demo", "S-DEMO"]]
                ]);
                await db.query("INSERT INTO trabajadores (id, nombre, rut, cuadrilla_id) VALUES ?", [
                    [[1, "Terreno Demo Uno", "DEMO-T1", 1], [2, "Terreno Demo Dos", "DEMO-T2", 2],
                     [3, "Apoyo Demo Norte", "DEMO-APOYO", 1]]
                ]);
                await db.query("INSERT INTO cuadrilla_lideres (cuadrilla_id, trabajador_id) VALUES (1,1),(2,2)");
                for (const [usuario, [rol, trabajador]] of Object.entries(cuentas)) {
                    await db.execute("INSERT INTO usuarios (nombre_usuario, password_hash, rol, trabajador_id) VALUES (?,?,?,?)",
                        [usuario, await bcrypt.hash(config.cuentas[usuario], 12), rol, trabajador]);
                }
                const filas = [
                    ["D-CORTE-01", "CC-6101", "CORTE", "PENDIENTE", 1, null, "Sello pendiente"],
                    ["D-CORTE-02", "CC-6102", "CORTE", "COMPLETADO", 1, 1, "CORTE EFECTIVO"],
                    ["D-REP-01", "CC-6201", "REPOSICION", "FALLIDO", 1, 3, "SIN ACCESO"],
                    ["D-REP-02", "CC-6202", "REPOSICION", "PENDIENTE", 2, 2, "Reposición pendiente"],
                    ["D-LECT-APOYO", "CC-6301", "LECTURA", "PENDIENTE", 1, 3, null],
                    ["D-LECT-ENSAYO", "CC-6302", "LECTURA", "PENDIENTE", 1, 1, null],
                    ["D-LECT-RESPALDO", "CC-6303", "LECTURA", "PENDIENTE", 1, 1, null],
                    ["D-LECT-TELEFONO", "CC-6304", "LECTURA", "PENDIENTE", 1, 1, null]
                ].map((fila, i) => [...fila, fecha, "09:0" + i, "Avenida Demo " + (100 + i), "M-EXCEL-" + (100 + i)]);
                await db.query("INSERT INTO trabajos (aviso, cuenta_contrato, tipo, resultado, cuadrilla_id, trabajador_id, accion, fecha, hora, direccion, medidor) VALUES ?", [filas]);
                await db.commit();
            } catch (e) {
                await db.rollback();
                throw e;
            }
        } else {
            const [[{ nombre_usuario } = {}]] = await db.execute("SELECT nombre_usuario FROM usuarios WHERE nombre_usuario = ?", ["demo.admin"]);
            assert.equal(nombre_usuario, "demo.admin", "La base contiene un perfil diferente");
        }
        const marca = await fs.readFile(loc.ready, "utf8").then(JSON.parse, e => {
            if (e.code !== "ENOENT") throw e;
            return null;
        });
        await archivos(loc, marca?.fecha || fecha);
        await fs.writeFile(loc.ready, JSON.stringify({ entorno: dbName, fecha: marca?.fecha || fecha }) + "\n");
    } finally {
        await db.end();
    }
}

async function servir(loc, config) {
    const { db } = await baseVerificada(loc, config);
    await db.end();
    await fs.access(loc.ready);
    const webRoot = path.join(capstoneRoot, "build-web", "browser");
    await fs.access(path.join(webRoot, "index.html"));
    const express = require("express");
    Object.assign(process.env, {
        DB_HOST: host, DB_PORT: String(config.dbPort), DB_USER: "root", DB_PASSWORD: config.dbPassword,
        DB_NAME: dbName, DB_SSL: "false", JWT_SECRET: config.jwt, JWT_EXPIRES_IN: "8h",
        UPLOADS_DIR: loc.uploads, TRUST_PROXY_HOPS: "0", CORS_ORIGINS: "", DOTENV_CONFIG_QUIET: "true"
    });
    const servidor = express();
    servidor.disable("x-powered-by");
    servidor.get("/__capstone", (_req, res) => res.json({ entorno: dbName, mysql: config.dbPort }));
    servidor.use(require("../src/app"));
    servidor.use(express.static(webRoot));
    servidor.get(/^\/(?:login|trabajos|importar|usuarios|cuadrillas)?$/, (_req, res) => res.sendFile("index.html", { root: webRoot }));
    servidor.listen(config.appPort, host).on("listening", () => console.log("Capstone en http://" + host + ":" + config.appPort))
        .on("error", e => { console.error("No se pudo iniciar Capstone", e.code); process.exit(1); });
}

async function main() {
    const [accion, perfil, appPort, dbPort] = process.argv.slice(2);
    const loc = ubicaciones(perfil);
    if (accion === "configurar") return configurar(loc, Number(appPort), Number(dbPort));
    const config = await leerConfig(loc);
    if (accion === "preparar") return preparar(loc, config);
    if (accion === "servir") return servir(loc, config);
    if (accion === "verificar-db" || accion === "apagar-db") {
        const { db, identidad } = await baseVerificada(loc, config);
        try {
            if (accion === "apagar-db") await db.query("SHUTDOWN");
            else console.log("MySQL demo " + identidad.version + " en " + host + ":" + identidad.puerto);
        } finally { await db.end().catch(() => {}); }
        return;
    }
    throw new Error("Acción Capstone desconocida");
}

if (require.main === module) main().catch(e => {
    console.error("Capstone:", e.code || e.message);
    process.exitCode = 1;
});

module.exports = { ubicaciones, leerConfig, baseVerificada };
