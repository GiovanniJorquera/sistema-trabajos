const { randomUUID } = require("node:crypto");

const detalles = new Map([
    ["ER_NO_SUCH_TABLE", "La consulta requiere una tabla que no existe"],
    ["ER_BAD_FIELD_ERROR", "La consulta requiere una columna que no existe"],
    ["ER_TABLEACCESS_DENIED_ERROR", "La cuenta de MySQL carece de permisos sobre una tabla"],
    ["ER_LOCK_DEADLOCK", "MySQL revirtió la transacción por interbloqueo"],
    ["ER_LOCK_WAIT_TIMEOUT", "Se agotó la espera de un bloqueo de MySQL"],
    ["CUADRILLA_LIDERES_ESQUEMA", "No se encontró un esquema compatible de líderes de cuadrilla"]
]);

function identificarSolicitud(req, res, next) {
    req.idSolicitud = randomUUID();
    res.set("X-Request-Id", req.idSolicitud);
    next();
}

function registrarErrorInterno(req, controlador, error) {
    const codigo = typeof error.code === "string" && /^[A-Z][A-Z0-9_]{0,63}$/.test(error.code)
        ? error.code : "ERROR_INTERNO";
    console.error(JSON.stringify({
        evento: "error_http",
        solicitud: req.idSolicitud,
        metodo: req.method,
        ruta: typeof req.route?.path === "string" ? req.baseUrl + req.route.path : "(sin ruta resuelta)",
        controlador,
        codigo,
        errno: Number.isInteger(error.errno) ? error.errno : undefined,
        estadoSql: typeof error.sqlState === "string" && /^[A-Z0-9]{5}$/.test(error.sqlState) ? error.sqlState : undefined,
        detalle: detalles.get(codigo)
    }));
}

module.exports = { identificarSolicitud, registrarErrorInterno };
