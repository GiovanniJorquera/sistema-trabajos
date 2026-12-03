const mysql = require("mysql2/promise");
const opcionesDb = require("./src/config/opciones-db");

const columnas = [
    ["direccion", "VARCHAR(255) NULL"],
    ["localidad", "VARCHAR(100) NULL"],
    ["medidor", "VARCHAR(100) NULL"],
    ["coordenada_x", "VARCHAR(50) NULL"],
    ["coordenada_y", "VARCHAR(50) NULL"]
];

async function migrarUbicacion(connection) {
    for (const [nombre, tipo] of columnas) {
        const [existentes] = await connection.execute(
            "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trabajos' AND COLUMN_NAME = ?",
            [nombre]
        );

        if (existentes.length === 0) {
            await connection.query(
                `ALTER TABLE trabajos ADD COLUMN ${nombre} ${tipo}`
            );
            console.log(`Columna ${nombre} agregada.`);
        }
    }
}

async function main() {
    require("dotenv").config();
    const connection = await mysql.createConnection(opcionesDb());
    try {
        await migrarUbicacion(connection);
        console.log("Migración de ubicación de trabajos completada.");
    } finally {
        await connection.end();
    }
}

if (require.main === module) {
    main().catch(error => {
        console.error("Error al migrar columnas de trabajos:", error.code || error.message);
        process.exitCode = 1;
    });
}

module.exports = { migrarUbicacion };
