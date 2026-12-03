const mysql = require("mysql2/promise");
require("dotenv").config();

const opcionesDb = require("./opciones-db");
const { setTimeout: esperar } = require("node:timers/promises");

const pool = mysql.createPool({
    ...opcionesDb(),

    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    ...(process.env.DB_READ_ONLY === "true" && { maxIdle: 2, idleTimeout: 5_000, keepAliveInitialDelay: 1_000 })
});

if (process.env.DB_READ_ONLY === "true") {
    pool.on("connection", connection => {
        // El pool emite connection antes de asignar la conexión a la primera solicitud.
        connection.query("SET SESSION TRANSACTION READ ONLY", error => {
            if (!error) return;
            console.error("No se pudo garantizar una conexión de solo lectura", error.code);
            connection.destroy();
        });
    });

    // Solo consultas. Nunca se repite automáticamente una escritura o una transacción.
    for (const method of ["query", "execute"]) {
        const consultar = pool[method].bind(pool);
        pool[method] = async (...args) => {
            try {
                return await consultar(...args);
            } catch (error) {
                if (!["ECONNRESET", "PROTOCOL_CONNECTION_LOST", "EPIPE"].includes(error.code)) throw error;
                await esperar(150);
                return consultar(...args);
            }
        };
    }
}

module.exports = pool;