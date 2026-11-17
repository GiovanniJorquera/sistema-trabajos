const pool = require("../config/database");

async function obtenerMotivosFallo(req, res, next) {
    try {
        const { tipo } = req.query; // opcional: 'CORTE' o 'REPOSICION'
        let query = "SELECT id, codigo, descripcion, aplica_a, requiere_foto, activo FROM motivos_fallo WHERE activo = 1";
        const params = [];

        if (tipo) {
            query += " AND (aplica_a = ? OR aplica_a = 'AMBOS')";
            params.push(tipo.toUpperCase());
        }

        query += " ORDER BY id ASC";

        const [rows] = await pool.query(query, params);

        return res.json({
            success: true,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    obtenerMotivosFallo
};
