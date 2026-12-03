CREATE TABLE IF NOT EXISTS cuadrillas (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    codigo VARCHAR(50),
    activa BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS trabajadores (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    rut VARCHAR(20),
    activo BOOLEAN DEFAULT TRUE,
    cuadrilla_id INT,
    FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS usuarios (
    id INT AUTO_INCREMENT PRIMARY KEY,
    trabajador_id INT NULL,
    nombre_usuario VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    rol VARCHAR(50) NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    version_sesion INT UNSIGNED NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (trabajador_id) REFERENCES trabajadores(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS importaciones (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nombre_archivo VARCHAR(255) NOT NULL,
    tipo_archivo VARCHAR(50),
    fecha_importacion VARCHAR(50),
    usuario_id INT,
    total_registros INT DEFAULT 0,
    registros_validos INT DEFAULT 0,
    registros_error INT DEFAULT 0,
    estado VARCHAR(50) DEFAULT 'COMPLETADA',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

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
