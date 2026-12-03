const pool = require("../config/database");

let esquema;

function consultarEsquema() {
    if (!esquema) {
        esquema = pool.execute(
            `SELECT TABLE_NAME AS tabla, COLUMN_NAME AS columna
             FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()
             AND ((TABLE_NAME = 'usuarios' AND COLUMN_NAME = 'version_sesion')
               OR (TABLE_NAME = 'cuadrillas' AND COLUMN_NAME = 'lider_id')
               OR TABLE_NAME = 'cuadrilla_lideres')`
        ).then(([columnas]) => new Set(columnas.map(({ tabla, columna }) => `${tabla}.${columna}`))).catch(error => {
            esquema = null;
            throw error;
        });
    }
    return esquema;
}

async function columnaVersionSesion() {
    if (process.env.DB_READ_ONLY === "true" && !(await consultarEsquema()).has("usuarios.version_sesion")) {
        return "0 AS version_sesion";
    }
    return "u.version_sesion";
}

async function origenLiderCuadrilla() {
    const columnas = await consultarEsquema();
    if (columnas.has("cuadrilla_lideres.cuadrilla_id") && columnas.has("cuadrilla_lideres.trabajador_id")) {
        return { join: "LEFT JOIN cuadrilla_lideres l ON l.cuadrilla_id = c.id", id: "l.trabajador_id", legado: false };
    }
    if (columnas.has("cuadrillas.lider_id") && ![...columnas].some(columna => columna.startsWith("cuadrilla_lideres."))) {
        return { join: "", id: "c.lider_id", legado: true };
    }
    throw Object.assign(new Error("No se encontró el esquema de líderes de cuadrilla"), { code: "CUADRILLA_LIDERES_ESQUEMA" });
}

module.exports = { columnaVersionSesion, origenLiderCuadrilla };
