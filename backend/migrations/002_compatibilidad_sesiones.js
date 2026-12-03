const COLUMNAS = {
    cuadrillas: [["activa", "BOOLEAN NOT NULL DEFAULT TRUE"]],
    usuarios: [
        ["trabajador_id", "INT NULL"],
        ["nombre_usuario", "VARCHAR(100) NULL UNIQUE"],
        ["password_hash", "VARCHAR(255) NULL"],
        ["activo", "BOOLEAN NOT NULL DEFAULT FALSE"],
        ["version_sesion", "INT UNSIGNED NOT NULL DEFAULT 0"]
    ],
    lecturas_ocr: [["usuario_id", "INT NULL"]]
};

async function migrarCompatibilidadSesiones(connection) {
    for (const [tabla, columnas] of Object.entries(COLUMNAS)) {
        for (const [nombre, definicion] of columnas) {
            const [filas] = await connection.execute(
                "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
                [tabla, nombre]
            );
            if (filas.length === 0) await connection.query("ALTER TABLE " + tabla + " ADD COLUMN " + nombre + " " + definicion);
        }
    }
}

module.exports = { migrarCompatibilidadSesiones };
