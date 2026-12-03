const pool = require("../config/database");
const { columnaVersionSesion } = require("./esquema-consulta.service");

async function buscarCuenta(id) {
    const [[cuenta]] = await pool.execute(
        "SELECT u.id, u.activo, u.rol, " + await columnaVersionSesion() + ", u.trabajador_id, t.activo AS trabajador_activo, " +
        "CASE WHEN c.activa THEN c.id ELSE NULL END AS cuadrilla_id " +
        "FROM usuarios u LEFT JOIN trabajadores t ON t.id = u.trabajador_id " +
        "LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id WHERE u.id = ? LIMIT 1", [id]
    );
    return cuenta;
}

module.exports = { buscarCuenta };
