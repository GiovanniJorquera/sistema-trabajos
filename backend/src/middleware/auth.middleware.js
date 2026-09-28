
const jwt = require("jsonwebtoken");

function verificarToken(req, res, next) {
    const encabezado = req.headers.authorization;

    if (!encabezado || !encabezado.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Debes iniciar sesión"
        });
    }

    const token = encabezado.split(" ")[1];

    try {
        const datos = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        req.usuario = datos;
        next();
    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token inválido o vencido"
        });
    }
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