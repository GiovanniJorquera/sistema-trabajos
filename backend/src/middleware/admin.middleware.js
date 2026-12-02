const pool = require("../config/database");
const { verificarToken, permitirRoles } = require("./auth.middleware");

async function verificarAdministradorVigente(req, res, next) {
    try {
        const [[usuario]] = await pool.execute(
            "SELECT id FROM usuarios WHERE id = ? AND activo = TRUE AND rol = 'ADMIN'",
            [req.usuario.id]
        );
        if (!usuario) return res.status(403).json({ success: false, message: "La cuenta no tiene permisos de administración vigentes" });
        return next();
    } catch (error) {
        console.error("Error al comprobar administración", error.code);
        return res.status(500).json({ success: false, message: "No se pudo comprobar el permiso" });
    }
}

module.exports = [verificarToken, permitirRoles("ADMIN"), verificarAdministradorVigente];
