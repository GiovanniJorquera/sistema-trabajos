const pool = require("../config/database");

let esquema;

function consultarEsquema() {
    if (!esquema) {
        esquema = pool.execute(
            `SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna
             FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
             AND ((TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'version_sesion')
               OR (TABLE_NAME = 'cuadrillas' AND COLUMN_NAME = 'lider_id')
               OR (TABLE_NAME = 'cuadrilla_lideres' AND COLUMN_NAME = 'trabajador_id'))`
        ).then(([columnas]) => new Set(columnas.map(({ tabla }) => tabla))).catch(error => {
            esquema = null;
            throw error;
        });
    }
    return esquema;
}

async function columnaVersionSesion() {
    if (process.env.DB_READ_ONLY === "true" && !(await consultarEsquema()).has("usuarios")) {
        return "0 AS version_sesion";
    }
    return "u.version_sesion";
}

async function origenLiderCuadrilla() {
    if (process.env.DB_READ_ONLY === "true") {
        const tablas = await consultarEsquema();
        if (!tablas.has("cuadrilla_lideres")) {
            return { join: "", id: tablas.has("cuadrillas") ? "c.lider_id" : "NULL" };
        }
    }
    return { join: "LEFT JOIN cuadrilla_lideres l ON l.cuadrilla_id = c.id", id: "l.trabajador_id" };
}

module.exports = { columnaVersionSesion, origenLiderCuadrilla };
