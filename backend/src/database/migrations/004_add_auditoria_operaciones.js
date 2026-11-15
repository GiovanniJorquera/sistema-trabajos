module.exports = {
    version: "004_add_auditoria_operaciones",
    description: "Crear tabla auditoria_operaciones para registrar eventos operativos y del sistema",

    async up(connection) {
        await connection.query(`
            CREATE TABLE IF NOT EXISTS auditoria_operaciones (
                id INT AUTO_INCREMENT PRIMARY KEY,
                usuario_id INT NULL,
                accion VARCHAR(100) NOT NULL,
                entidad VARCHAR(100) NOT NULL,
                entidad_id VARCHAR(100) NULL,
                detalles JSON NULL,
                ip_origen VARCHAR(50) NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                INDEX idx_auditoria_entidad (entidad, entidad_id),
                INDEX idx_auditoria_usuario (usuario_id),
                FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);
    }
};
