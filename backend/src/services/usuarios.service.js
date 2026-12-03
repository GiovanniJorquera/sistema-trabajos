const { randomUUID } = require("node:crypto");

async function crearUsuario(connection, { nombre, hash, rol, trabajadorId, activo }) {
    const [legacy] = await connection.query(
        "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'usuarios' AND COLUMN_NAME IN ('nombre', 'email', 'password')"
    );
    const valoresLegacy = { nombre, email: randomUUID() + "@invalid", password: "!" };
    const columnas = ["nombre_usuario", "password_hash", "rol", "trabajador_id", "activo"];
    const valores = [nombre, hash, rol, trabajadorId, activo];
    for (const { COLUMN_NAME } of legacy) {
        columnas.push(COLUMN_NAME);
        valores.push(valoresLegacy[COLUMN_NAME]);
    }
    const sql = "INSERT INTO usuarios (" + columnas.join(", ") + ") VALUES (" + valores.map(() => "?").join(", ") + ")";
    const [result] = await connection.execute(sql, valores);
    return result.insertId;
}

module.exports = { crearUsuario };
