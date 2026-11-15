const bcrypt = require("bcryptjs");

module.exports = {
    version: "001_baseline_schema",
    description: "Crear y asegurar estructura base de tablas del sistema y usuario admin",

    async up(connection) {
        // 1. cuadrillas
        await connection.query(`
            CREATE TABLE IF NOT EXISTS cuadrillas (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nombre VARCHAR(100) NOT NULL,
                codigo VARCHAR(50),
                activa BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB;
        `);

        // 2. trabajadores
        await connection.query(`
            CREATE TABLE IF NOT EXISTS trabajadores (
                id INT AUTO_INCREMENT PRIMARY KEY,
                rut VARCHAR(20),
                nombre VARCHAR(100) NOT NULL,
                activo BOOLEAN DEFAULT TRUE,
                cuadrilla_id INT,
                FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);

        // 3. usuarios
        await connection.query(`
            CREATE TABLE IF NOT EXISTS usuarios (
                id INT AUTO_INCREMENT PRIMARY KEY,
                trabajador_id INT,
                nombre_usuario VARCHAR(100) UNIQUE NOT NULL,
                password_hash VARCHAR(255) NOT NULL,
                rol VARCHAR(50) DEFAULT 'operador',
                activo BOOLEAN DEFAULT TRUE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (trabajador_id) REFERENCES trabajadores(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);

        // 4. importaciones
        await connection.query(`
            CREATE TABLE IF NOT EXISTS importaciones (
                id INT AUTO_INCREMENT PRIMARY KEY,
                nombre_archivo VARCHAR(255) NOT NULL,
                tipo_archivo VARCHAR(50),
                usuario_id INT,
                total_registros INT DEFAULT 0,
                registros_validos INT DEFAULT 0,
                registros_error INT DEFAULT 0,
                estado VARCHAR(50) DEFAULT 'COMPLETADA',
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB;
        `);

        // 5. trabajos (base)
        await connection.query(`
            CREATE TABLE IF NOT EXISTS trabajos (
                id INT AUTO_INCREMENT PRIMARY KEY,
                cuenta_contrato VARCHAR(50) NOT NULL,
                aviso VARCHAR(50),
                fecha VARCHAR(20),
                hora VARCHAR(20),
                tipo VARCHAR(50),
                accion VARCHAR(100),
                cuadrilla_id INT,
                estado_plataforma VARCHAR(100) DEFAULT 'Asignado a Contratista',
                estado_respuesta VARCHAR(100) DEFAULT 'Pendiente',
                resultado VARCHAR(100) DEFAULT 'FALLIDO',
                importacion_id INT,
                trabajador_id INT,
                direccion VARCHAR(255),
                localidad VARCHAR(100),
                medidor VARCHAR(100),
                coordenada_x VARCHAR(50),
                coordenada_y VARCHAR(50),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                FOREIGN KEY (importacion_id) REFERENCES importaciones(id) ON DELETE SET NULL,
                FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE SET NULL
            ) ENGINE=InnoDB;
        `);

        // 6. Asegurar usuario admin por defecto si no existe
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash("123456", salt);
        await connection.query(`
            INSERT INTO usuarios (nombre_usuario, password_hash, rol, activo)
            VALUES (?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE rol = VALUES(rol), activo = VALUES(activo)
        `, ["admin@oficina.cl", passwordHash, "ADMIN", true]);
    }
};
