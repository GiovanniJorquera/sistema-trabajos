const jwt = require("jsonwebtoken");
const sesiones = require("../src/services/sesiones.service");

const cuentas = new Map();
sesiones.buscarCuenta = async id => cuentas.get(id);

function sign(claims, secret) {
    cuentas.set(claims.id, {
        activo: true, trabajador_activo: true, version_sesion: 0,
        trabajador_id: null, cuadrilla_id: null, ...claims
    });
    return jwt.sign(claims, secret, { expiresIn: "10m" });
}

module.exports = { sign, cuentas };
