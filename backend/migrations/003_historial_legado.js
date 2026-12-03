const faltantes = [
    ["accion", "VARCHAR(100) NULL"],
    ["alerta_id", "INT NULL"],
    ["valor_anterior", "VARCHAR(255) NULL"],
    ["observacion", "TEXT NULL"]
];

async function migrarHistorialLegado(connection) {
    const [columnas] = await connection.execute(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'historial_cambios'"
    );
    if (!columnas.length) throw new Error("Falta la tabla historial_cambios");
    const presentes = new Set(columnas.map(({ COLUMN_NAME }) => COLUMN_NAME));
    const nuevas = faltantes.filter(([nombre]) => !presentes.has(nombre));
    if (nuevas.length) {
        await connection.query("ALTER TABLE historial_cambios " +
            nuevas.map(([nombre, tipo]) => "ADD COLUMN " + nombre + " " + tipo).join(", "));
    }
}

module.exports = { migrarHistorialLegado };
