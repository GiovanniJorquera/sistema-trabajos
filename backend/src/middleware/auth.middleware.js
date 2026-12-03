
const jwt = require("jsonwebtoken");

const sesiones = require("../services/sesiones.service");
const { roles } = require("./permisos");

const tokenInvalido = res => res.status(401).json({ success: false, message: "Token inválido o vencido" });

async function verificarToken(req, res, next) {
    const encabezado = req.get("Authorization");
    const token = /^Bearer ([^\s]+)$/i.exec(encabezado || "")?.[1];
    if (!token) return tokenInvalido(res);

    let datos;
    try {
        datos = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"], maxAge: "24h" });
        if (!Number.isSafeInteger(datos.id) || datos.id <= 0 || !Number.isFinite(datos.exp)) return tokenInvalido(res);
    } catch {
        return tokenInvalido(res);
    }

    const cuenta = await sesiones.buscarCuenta(datos.id);
    if (!cuenta?.activo || cuenta.rol !== datos.rol || !roles.has(cuenta.rol) ||
        cuenta.version_sesion !== (datos.version_sesion ?? 0) ||
        (cuenta.rol === "TRABAJADOR" && cuenta.trabajador_id != null && !cuenta.trabajador_activo)) {
        return tokenInvalido(res);
    }

    req.usuario = {
        id: cuenta.id, rol: cuenta.rol, trabajador_id: cuenta.trabajador_id, cuadrilla_id: cuenta.cuadrilla_id
    };
    next();
}

function permitirRoles(...rolesPermitidos) {
    return (req, res, next) => {
        if (!req.usuario ||
            !rolesPermitidos.includes(req.usuario.rol)) {
            return res.status(403).json({
                success: false,
                message: "No tienes permisos para esta operación"
            });
        }

        next();
    };
}

module.exports = {
    verificarToken,
    permitirRoles
};