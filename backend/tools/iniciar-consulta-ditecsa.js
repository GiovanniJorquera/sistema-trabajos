const { readFileSync } = require("node:fs");
const path = require("node:path");
const { randomBytes } = require("node:crypto");
const dotenv = require("dotenv");

async function main() {
    const [archivoEnv, certificado] = process.argv.slice(2);
    if (!archivoEnv || !certificado) {
        throw new Error("Uso: node backend/tools/iniciar-consulta-ditecsa.js RUTA_ENV RUTA_CA");
    }
    const env = dotenv.parse(readFileSync(archivoEnv));
    if (env.DB_HOST !== "sistema-trabajos-sistema-oficina.c.aivencloud.com" ||
        Number(env.DB_PORT) !== 17293 || env.DB_NAME !== "defaultdb" ||
        env.DB_SSL !== "true" || !env.DB_USER || !env.DB_PASSWORD) {
        throw new Error("El archivo de configuración no identifica el Aiven habitual de DITECSA");
    }
    Object.assign(process.env, env, {
        DB_READ_ONLY: "true",
        DB_SSL_CA: "",
        DB_SSL_CA_FILE: path.resolve(certificado),
        // La sesión local no comparte firma con el servicio público.
        JWT_SECRET: randomBytes(32).toString("hex"),
        TRUST_PROXY_HOPS: "0",
        CORS_ORIGINS: "http://localhost:4200,http://127.0.0.1:4200",
        UPLOADS_DIR: path.resolve(path.dirname(archivoEnv), env.UPLOADS_DIR || "uploads")
    });
    const puerto = Number(env.PORT || 3000);
    if (!Number.isSafeInteger(puerto) || puerto < 1024 || puerto > 65535 || puerto === 4200) {
        throw new Error("Puerto local del backend inválido");
    }

    const pool = require("../src/config/database");
    try {
        const [[db]] = await pool.query("SELECT DATABASE() AS esquema, @@session.transaction_read_only AS soloLectura");
        const [[tls]] = await pool.query("SHOW SESSION STATUS LIKE 'Ssl_cipher'");
        if (db.esquema !== "defaultdb" || Number(db.soloLectura) !== 1 || !tls?.Value) {
            throw new Error("No se comprobó el esquema, TLS o la protección de solo lectura");
        }
        const app = require("../src/app");
        await new Promise((resolve, reject) => {
            const servidor = app.listen(puerto, "127.0.0.1", resolve);
            servidor.once("error", reject);
        });
        console.log("DITECSA Aiven, defaultdb por TLS y en solo lectura. API en http://127.0.0.1:" + puerto + "/api");
    } catch (error) {
        await pool.end();
        throw error;
    }
}

main().catch(error => {
    console.error("No se pudo iniciar la consulta DITECSA:", error.code || error.message);
    process.exitCode = 1;
});
