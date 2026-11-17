module.exports = {
    version: "009_create_evidencias_table",
    description: "Crear tabla evidencias para almacenamiento y trazabilidad de fotografías de terreno",

    async up(connection) {
        await connection.query(`
            CREATE TABLE IF NOT EXISTS evidencias (
                id INT AUTO_INCREMENT PRIMARY KEY,
                trabajo_id INT NOT NULL,
                tipo_evidencia ENUM('MEDIDOR', 'SELLO', 'FACHADA', 'IMPEDIMENTO', 'OTRO') NOT NULL DEFAULT 'OTRO',
                nombre_archivo VARCHAR(255) NOT NULL,
                ruta_archivo VARCHAR(255) NOT NULL,
                mimetype VARCHAR(100) NULL,
                tamanio_bytes INT NULL,
                latitud DECIMAL(10, 7) NULL,
                longitud DECIMAL(10, 7) NULL,
                timestamp_captura VARCHAR(50) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_evidencias_trabajo (trabajo_id),
                CONSTRAINT fk_evidencias_trabajo
                    FOREIGN KEY (trabajo_id) REFERENCES trabajos(id)
                    ON DELETE CASCADE
            ) ENGINE=InnoDB;
        `);
    }
};
