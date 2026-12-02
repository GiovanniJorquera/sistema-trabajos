const pool = require("../config/database");

function idValido(value) {
    return Number.isSafeInteger(value) && value > 0;
}

function rechazar(status, message) {
    throw Object.assign(new Error(message), { status });
}

async function obtenerCargaCuadrillas(_req, res) {
    try {
        const [data] = await pool.query(`
            SELECT c.id, c.nombre,
              COUNT(CASE WHEN t.resultado IN ('PENDIENTE', 'POR_REVISAR') THEN 1 END) AS trabajos_pendientes,
              COUNT(t.id) AS total_trabajos_asignados
            FROM cuadrillas c LEFT JOIN trabajos t ON t.cuadrilla_id = c.id
            WHERE c.activa = TRUE GROUP BY c.id, c.nombre ORDER BY c.nombre
        `);
        return res.json({ success: true, total: data.length, data });
    } catch (error) {
        console.error("Error al consultar carga de cuadrillas", error.code);
        return res.status(500).json({ success: false, message: "Error al consultar cuadrillas" });
    }
}

async function guardar(req, res, ids) {
    const destino = req.body?.cuadrilla_id;
    if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || !ids.every(idValido)
        || (destino !== null && !idValido(destino))) {
        return res.status(400).json({ success: false, message: "Trabajos o cuadrilla no válidos" });
    }

    const unicos = [...new Set(ids)].sort((a, b) => a - b);
    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();
        if (destino !== null) {
            const [[cuadrilla]] = await connection.execute("SELECT id FROM cuadrillas WHERE id = ? AND activa = TRUE FOR UPDATE", [destino]);
            if (!cuadrilla) rechazar(404, "Cuadrilla activa no encontrada");
        }
        const [trabajos] = await connection.query(`
            SELECT id, cuadrilla_id, trabajador_id, resultado, origen_cierre
            FROM trabajos WHERE id IN (?) ORDER BY id FOR UPDATE
        `, [unicos]);
        if (trabajos.length !== unicos.length) rechazar(404, "Uno o más trabajos no existen");
        const cambios = trabajos.filter(t => t.cuadrilla_id !== destino);
        if (cambios.some(t => !["PENDIENTE", "POR_REVISAR"].includes(t.resultado) || t.origen_cierre === "ANDROID" || t.trabajador_id != null)) {
            rechazar(409, "Sólo se pueden mover trabajos pendientes sin Trabajador asignado ni Cierre Android");
        }
        if (cambios.length) {
            await connection.query("UPDATE trabajos SET cuadrilla_id = ? WHERE id IN (?)", [destino, cambios.map(t => t.id)]);
            await connection.query(`
                INSERT INTO historial_cambios (trabajo_id, usuario_id, accion, campo, valor_anterior, valor_nuevo)
                VALUES ?
            `, [cambios.map(t => [t.id, req.usuario.id, "ASIGNAR_CUADRILLA", "cuadrilla_id", t.cuadrilla_id, destino])]);
        }
        await connection.commit();
        return res.json({ success: true, data: { total_actualizados: cambios.length, cuadrilla_id: destino } });
    } catch (error) {
        if (connection) await connection.rollback().catch(() => {});
        if (!error.status) console.error("Error de despacho", error.code);
        return res.status(error.status || 500).json({ success: false, message: error.status ? error.message : "Error al asignar trabajos" });
    } finally {
        connection?.release();
    }
}

const asignarCuadrilla = (req, res) => guardar(req, res, [Number(req.params.id)]);
const asignarCuadrillaMasivo = (req, res) => guardar(req, res, req.body?.trabajo_ids);
module.exports = { obtenerCargaCuadrillas, asignarCuadrilla, asignarCuadrillaMasivo };
