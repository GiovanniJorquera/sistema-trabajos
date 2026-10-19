const mysql = require("mysql2/promise");
require("dotenv").config();

const columnas = [
    ["direccion", "VARCHAR(255) NULL"],
    ["localidad", "VARCHAR(100) NULL"],
    ["medidor", "VARCHAR(100) NULL"],
    ["coordenada_x", "VARCHAR(50) NULL"],
    ["coordenada_y", "VARCHAR(50) NULL"]
];

async function migrar() {
    let connection;

    try {
        connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 17293),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            ssl: process.env.DB_SSL === "true"
                ? { rejectUnauthorized: false }
                : false
        });

        for (const [nombre, tipo] of columnas) {
            const [existentes] = await connection.execute(
                "SHOW COLUMNS FROM trabajos LIKE ?",
                [nombre]
            );

            if (existentes.length === 0) {
                await connection.query(
                    `ALTER TABLE trabajos ADD COLUMN ${nombre} ${tipo}`
                );
                console.log(`Columna ${nombre} agregada.`);
            }
        }

        console.log("Migración de ubicación de trabajos completada.");
    } catch (error) {
        console.error("Error al migrar columnas de trabajos:", error);
        process.exitCode = 1;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

migrar();