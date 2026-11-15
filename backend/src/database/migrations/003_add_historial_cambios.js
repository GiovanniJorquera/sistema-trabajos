module.exports = {
    version: "003_add_historial_cambios",
    description: "Crear tabla historial_cambios para trazabilidad y auditoría de modificaciones de trabajos",

    async up(connection) {
        await connection.query(`
            CREATE TABLE IF NOT EXISTS historial_cambios (
                id INT AUTO_INCREMENT PRIMARY KEY,
                trabajo_id INT NOT NULL,
                campo VARCHAR(100) NOT NULL,
                valor_previo TEXT NULL,
                valor_nuevo TEXT NULL,
                fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                importacion_id INT NULL,
                usuario_id INT NULL,
                INDEX idx_historial_trabajo (trabajo_id),
                INDEX idx_historial_importacion (importacion_id),
                FOREIGN KEY (trabajo_id) REFERENCES trabajos(id) ON DELETE CASCADE,
                FOREIGN KEY (importacion_id) REFERENCES importaciones(id) ON DELETE SET NULL,
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);
    }
};
