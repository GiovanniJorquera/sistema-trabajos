const mysql = require("mysql2/promise");
require("dotenv").config();

const COLUMNAS_TRABAJOS = [
    ["origen_cierre", "ENUM('EXCEL', 'ANDROID', 'OFICINA') NOT NULL DEFAULT 'EXCEL'"],
    ["cerrado_en", "DATETIME NULL"],
    ["numero_sello", "VARCHAR(50) NULL"],
    ["observacion", "TEXT NULL"]
];

const SQL_LECTURAS_OCR = `
CREATE TABLE IF NOT EXISTS lecturas_ocr (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trabajo_id INT NOT NULL,
    client_event_id VARCHAR(64) NOT NULL UNIQUE,
    indice_consumo VARCHAR(50) NULL,
    indice_ocr_sugerido VARCHAR(50) NULL,
    medidor_detectado VARCHAR(100) NULL,
    foto_url VARCHAR(255) NULL,
    gps_lat DECIMAL(10, 7) NULL,
    gps_lng DECIMAL(10, 7) NULL,
    trabajador_id INT NULL,
    capturado_en DATETIME NULL,
    observacion TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
    FOREIGN KEY (trabajador_id) REFERENCES trabajadores(id) ON DELETE SET NULL
);
`;

const SQL_ALERTAS_DISCREPANCIA = `
CREATE TABLE IF NOT EXISTS alertas_discrepancia (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trabajo_id INT NOT NULL,
    importacion_id INT NULL,
    lectura_ocr_id INT NULL,
    tipo_alerta ENUM('MEDIDOR_DISCREPANTE', 'MEDIDOR_NUEVO', 'CONFLICTO_RESULTADO', 'CONFLICTO_CUADRILLA') NOT NULL,
    estado ENUM('PENDIENTE', 'RESUELTA', 'DESCARTADA') NOT NULL DEFAULT 'PENDIENTE',
    valor_excel VARCHAR(255) NULL,
    valor_terreno VARCHAR(255) NULL,
    resolucion VARCHAR(100) NULL,
    observacion_supervisor TEXT NULL,
    resuelto_por_usuario_id INT NULL,
    resuelto_en DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
    FOREIGN KEY (importacion_id) REFERENCES importaciones(id) ON DELETE SET NULL,
    FOREIGN KEY (lectura_ocr_id) REFERENCES lecturas_ocr(id) ON DELETE SET NULL,
    FOREIGN KEY (resuelto_por_usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
`;

const SQL_HISTORIAL_CAMBIOS = `
CREATE TABLE IF NOT EXISTS historial_cambios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trabajo_id INT NOT NULL,
    importacion_id INT NULL,
    alerta_id INT NULL,
    usuario_id INT NULL,
    accion VARCHAR(100) NOT NULL,
    campo VARCHAR(100) NULL,
    valor_anterior VARCHAR(255) NULL,
    valor_nuevo VARCHAR(255) NULL,
    observacion TEXT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
    FOREIGN KEY (importacion_id) REFERENCES importaciones(id) ON DELETE SET NULL,
    FOREIGN KEY (alerta_id) REFERENCES alertas_discrepancia(id) ON DELETE SET NULL,
    FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
);
`;

async function migrarEsquemaOcr(connection) {
    for (const [nombre, definicion] of COLUMNAS_TRABAJOS) {
        const [existentes] = await connection.execute(
            "SHOW COLUMNS FROM trabajos LIKE ?",
            [nombre]
        );

        if (existentes.length === 0) {
            await connection.query(
                `ALTER TABLE trabajos ADD COLUMN ${nombre} ${definicion}`
            );
            console.log(`Columna trabajos.${nombre} agregada.`);
        }
    }

    await connection.query(SQL_LECTURAS_OCR);
    await connection.query(SQL_ALERTAS_DISCREPANCIA);
    await connection.query(SQL_HISTORIAL_CAMBIOS);
}

async function main() {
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

        await migrarEsquemaOcr(connection);
        console.log("Migración de esquema OCR y alertas completada.");
    } catch (error) {
        console.error("Error al migrar esquema OCR:", error);
        process.exitCode = 1;
    } finally {
        if (connection) {
            await connection.end();
        }
    }
}

if (require.main === module) {
    main();
}

module.exports = {
    COLUMNAS_TRABAJOS,
    SQL_LECTURAS_OCR,
    SQL_ALERTAS_DISCREPANCIA,
    SQL_HISTORIAL_CAMBIOS,
    migrarEsquemaOcr
};
