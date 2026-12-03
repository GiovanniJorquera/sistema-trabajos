const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const { readFile } = require("node:fs/promises");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const opcionesDb = require("./src/config/opciones-db");
const { migrarUbicacion } = require("./migrate-trabajos-ubicacion");
const { migrarEsquemaOcr } = require("./migrate-ocr-esquema");
const { migrarCompatibilidadSesiones } = require("./migrations/002_compatibilidad_sesiones");
const { crearUsuario } = require("./src/services/usuarios.service");

async function instalarEsquema(connection) {
    const [base] = await connection.query("SELECT DATABASE() AS nombre");
    if (!base[0]?.nombre) throw new Error("Selecciona una base de datos antes de inicializar.");
    const lock = "sistema-trabajos-" + createHash("sha256").update(base[0].nombre).digest("hex").slice(0, 40);
    const [[{ disponible }]] = await connection.execute("SELECT GET_LOCK(?, 30) AS disponible", [lock]);
    if (disponible !== 1) throw new Error("Otra instalación está ejecutando migraciones.");
    try {
        const esquema = await readFile(join(__dirname, "migrations/esquema-base.sql"), "utf8");
        for (const sentencia of esquema.split(";").map(texto => texto.trim()).filter(Boolean)) {
            await connection.query(sentencia);
        }
        await migrarUbicacion(connection);
        await migrarEsquemaOcr(connection);
        const lideres = await readFile(join(__dirname, "migrations/001_cuadrilla_lideres.sql"), "utf8");
        await connection.query(lideres);
        await migrarCompatibilidadSesiones(connection);
    } finally {
        await connection.execute("SELECT RELEASE_LOCK(?)", [lock]);
    }
}

async function crearAdministradorInicial(connection) {
    const nombre = process.env.INIT_ADMIN_USER?.trim();
    const password = process.env.INIT_ADMIN_PASSWORD;
    if (!nombre || nombre.length > 100 || !password || password.trim().length < 12 || Buffer.byteLength(password) > 72) {
        throw new Error("Define INIT_ADMIN_USER y una contraseña entre 12 caracteres y 72 bytes.");
    }
    const hash = await bcrypt.hash(password, 12);
    await crearUsuario(connection, { nombre, hash, rol: "ADMIN", trabajadorId: null, activo: true });
}

async function main() {
    require("dotenv").config();
    const config = opcionesDb();
    if (!config.host || !config.database || !config.user) throw new Error("Configura DB_HOST, DB_NAME y DB_USER explícitamente.");
    const connection = await mysql.createConnection(config);
    try {
        await instalarEsquema(connection);
        if (process.argv.includes("--crear-admin")) await crearAdministradorInicial(connection);
        console.log("Esquema instalado o actualizado.");
    } finally {
        await connection.end();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error("No se pudo preparar el esquema:", error.code || error.message);
        process.exitCode = 1;
    });
}

module.exports = { instalarEsquema };
