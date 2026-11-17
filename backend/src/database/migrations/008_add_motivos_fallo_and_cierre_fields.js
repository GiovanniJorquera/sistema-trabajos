module.exports = {
    version: "008_add_motivos_fallo_and_cierre_fields",
    description: "Crear tabla motivos_fallo con seed canónico y agregar campos de cierre/terreno en trabajos",

    async up(connection) {
        // 1. Crear tabla motivos_fallo
        await connection.query(`
            CREATE TABLE IF NOT EXISTS motivos_fallo (
                id INT AUTO_INCREMENT PRIMARY KEY,
                codigo VARCHAR(50) UNIQUE NOT NULL,
                descripcion VARCHAR(150) NOT NULL,
                aplica_a ENUM('CORTE', 'REPOSICION', 'AMBOS') DEFAULT 'AMBOS',
                requiere_foto BOOLEAN DEFAULT TRUE,
                activo BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB;
        `);

        // 2. Sembrar los 10 motivos canónicos (ADR 0003)
        const motivos = [
            ["CASA_CERRADA", "Casa cerrada / Sin moradores", "AMBOS", true, true],
            ["SIN_ACCESO", "Sin acceso a medidor / Obstáculo físico", "AMBOS", true, true],
            ["NO_PERMITE", "Morador opone resistencia / No permite acceso", "AMBOS", true, true],
            ["DIRECCION_NO_EXISTE", "Dirección no existe o no corresponde", "AMBOS", true, true],
            ["PERRO_BRAVO", "Peligro inminente / Animal bravo", "AMBOS", true, true],
            ["MEDIDOR_OTRA_CIA", "Medidor pertenece a otra compañía", "CORTE", true, true],
            ["YA_CORTADO", "Servicio ya suspendido con anterioridad", "CORTE", true, true],
            ["SIN_MEDIDOR", "Instalación sin medidor físico", "REPOSICION", true, true],
            ["FUGA_RIESGO", "Fuga detectada / Riesgo en instalación receptora", "REPOSICION", true, true],
            ["YA_CONECTADO", "Servicio ya se encuentra activo / habilitado", "REPOSICION", true, true]
        ];

        for (const [codigo, descripcion, aplica_a, requiere_foto, activo] of motivos) {
            await connection.query(`
                INSERT INTO motivos_fallo (codigo, descripcion, aplica_a, requiere_foto, activo)
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    descripcion = VALUES(descripcion),
                    aplica_a = VALUES(aplica_a),
                    requiere_foto = VALUES(requiere_foto),
                    activo = VALUES(activo);
            `, [codigo, descripcion, aplica_a, requiere_foto, activo]);
        }

        // 3. Agregar campos en tabla trabajos si no existen
        const [columnas] = await connection.query(`
            SELECT COLUMN_NAME 
            FROM INFORMATION_SCHEMA.COLUMNS 
            WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'trabajos'
        `);
        const colNames = new Set(columnas.map(c => c.COLUMN_NAME));

        if (!colNames.has("motivo_fallo_id")) {
            await connection.query(`
                ALTER TABLE trabajos
                ADD COLUMN motivo_fallo_id INT NULL AFTER resultado,
                ADD CONSTRAINT fk_trabajos_motivo_fallo
                    FOREIGN KEY (motivo_fallo_id) REFERENCES motivos_fallo(id)
                    ON DELETE SET NULL;
            `);
        }

        if (!colNames.has("observacion_fallo")) {
            await connection.query(`
                ALTER TABLE trabajos
                ADD COLUMN observacion_fallo VARCHAR(255) NULL AFTER motivo_fallo_id;
            `);
        }

        if (!colNames.has("lectura_medidor")) {
            await connection.query(`
                ALTER TABLE trabajos
                ADD COLUMN lectura_medidor VARCHAR(50) NULL AFTER observacion_fallo;
            `);
        }

        if (!colNames.has("numero_sello")) {
            await connection.query(`
                ALTER TABLE trabajos
                ADD COLUMN numero_sello VARCHAR(50) NULL AFTER lectura_medidor;
            `);
        }

        if (!colNames.has("evidencia_fotografica")) {
            await connection.query(`
                ALTER TABLE trabajos
                ADD COLUMN evidencia_fotografica BOOLEAN DEFAULT FALSE AFTER numero_sello;
            `);
        }
    }
};
