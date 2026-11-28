const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
require("dotenv").config();

async function updateDB() {
    try {
        console.log("Conectando a la base de datos Aiven para actualizar esquema...");
        const connection = await mysql.createConnection({
            host: process.env.DB_HOST,
            port: process.env.DB_PORT || 17293,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
            multipleStatements: true
        });

        console.log("Actualizando estructura de tablas...");

        const sql = `
        -- 1. Tabla cuadrillas
        CREATE TABLE IF NOT EXISTS cuadrillas (
            id INT AUTO_INCREMENT PRIMARY KEY,
            nombre VARCHAR(100) NOT NULL,
            codigo VARCHAR(50),
            activa BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        );

        -- 2. Tabla trabajadores
        CREATE TABLE IF NOT EXISTS trabajadores (
            id INT AUTO_INCREMENT PRIMARY KEY,
            rut VARCHAR(20),
            nombre VARCHAR(100) NOT NULL,
            activo BOOLEAN DEFAULT TRUE,
            cuadrilla_id INT,
            FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE SET NULL
        );

        -- 3. Tabla usuarios (Estructura requerida por auth.routes.js)
        DROP TABLE IF EXISTS usuarios;
        CREATE TABLE usuarios (
            id INT AUTO_INCREMENT PRIMARY KEY,
            trabajador_id INT,
            nombre_usuario VARCHAR(100) UNIQUE NOT NULL,
            password_hash VARCHAR(255) NOT NULL,
            rol VARCHAR(50) DEFAULT 'operador',
            activo BOOLEAN DEFAULT TRUE,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (trabajador_id) REFERENCES trabajadores(id) ON DELETE SET NULL
        );

        -- 4. Tabla importaciones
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
        );

        -- 5. Tabla trabajos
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
            origen_cierre ENUM('EXCEL', 'ANDROID', 'OFICINA') NOT NULL DEFAULT 'EXCEL',
            cerrado_en DATETIME NULL,
            numero_sello VARCHAR(50) NULL,
            observacion TEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uk_tipo_aviso (tipo, aviso),
            FOREIGN KEY (importacion_id) REFERENCES importaciones(id) ON DELETE SET NULL,
            FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE SET NULL
        );

        -- 6. Tabla lecturas_ocr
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

        -- 7. Tabla alertas_discrepancia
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

        await connection.query(sql);
        console.log("¡Tablas actualizadas correctamente!");

        // Generar el hash seguro con bcrypt para la contraseña '123456'
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash("123456", salt);

        // Insertar usuario administrador con el formato que exige auth.routes.js
        await connection.query(
            `INSERT INTO usuarios (nombre_usuario, password_hash, rol, activo) 
             VALUES (?, ?, ?, ?) 
             ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), rol = VALUES(rol)`,
            ["admin@oficina.cl", passwordHash, "ADMIN", true]
        );

        console.log("Usuario administrador creado/actualizado: admin@oficina.cl / 123456");

        await connection.end();
        process.exit(0);
    } catch (error) {
        console.error("Error al actualizar la BD:", error);
        process.exit(1);
    }
}

updateDB();