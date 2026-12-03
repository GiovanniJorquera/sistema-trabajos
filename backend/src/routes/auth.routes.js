
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/database");
const { columnaVersionSesion } = require("../services/esquema-consulta.service");
const { roles } = require("../middleware/permisos");
const { limitarFrecuencia } = require("../middleware/frecuencia");

const router = express.Router();

const limiteIp = limitarFrecuencia({ maximo: 50, ventanaMs: 15 * 60_000, clave: req => req.ip,
    mensaje: "Demasiados intentos de inicio de sesión. Intenta más tarde." });
const limiteCuenta = limitarFrecuencia({ maximo: 10, ventanaMs: 15 * 60_000,
    clave: req => req.ip + ":" + req.nombreLogin.toLowerCase().normalize("NFKC"),
    mensaje: "Demasiados intentos de inicio de sesión. Intenta más tarde." });
const hashAusente = bcrypt.hashSync(require("node:crypto").randomUUID(), 12);

function validarLogin(req, res, next) {
    const { nombre_usuario, password } = req.body || {};
    const nombre = typeof nombre_usuario === "string" ? nombre_usuario.trim() : "";
    if (!nombre || nombre.length > 100 || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ success: false, message: "Ingresa usuario y contraseña válidos" });
    }
    req.nombreLogin = nombre;
    next();
}

router.post("/login", limiteIp, validarLogin, limiteCuenta, async (req, res) => {
    try {
        const { password } = req.body;
        const [usuarios] = await pool.execute(
            `SELECT
                u.id,
                u.trabajador_id,
                u.nombre_usuario,
                u.password_hash,
                u.rol,
                u.activo,
                ${await columnaVersionSesion()},
                t.activo AS trabajador_activo,
                t.nombre AS nombre_trabajador,
                CASE WHEN c.activa THEN c.id ELSE NULL END AS cuadrilla_id,
                CASE WHEN c.activa THEN c.nombre ELSE NULL END AS nombre_cuadrilla
             FROM usuarios u
             LEFT JOIN trabajadores t
                ON t.id = u.trabajador_id
             LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
             WHERE u.nombre_usuario = ?
             LIMIT 1`,
            [req.nombreLogin]
        );

        const usuario = usuarios[0];
        const passwordValida = await bcrypt.compare(password, usuario?.password_hash || hashAusente);
        if (!usuario?.activo || !usuario.password_hash || !passwordValida || !roles.has(usuario.rol) ||
            (usuario.rol === "TRABAJADOR" && !usuario.trabajador_activo)) {
            return res.status(401).json({ success: false, message: "Usuario o contraseña incorrectos" });
        }

        const token = jwt.sign(
            {
                id: usuario.id,
                rol: usuario.rol,
                version_sesion: usuario.version_sesion,
                cuadrilla_id: usuario.cuadrilla_id,
                trabajador_id: usuario.trabajador_id
            },
            process.env.JWT_SECRET,
            {
                algorithm: "HS256",
                expiresIn: process.env.JWT_EXPIRES_IN || "8h"
            }
        );

        return res.json({
            success: true,
            message: "Inicio de sesión correcto",
            token,
            usuario: {
                id: usuario.id,
                nombre_usuario: usuario.nombre_usuario,
                rol: usuario.rol,
                trabajador_id: usuario.trabajador_id,
                nombre: usuario.nombre_trabajador,
                cuadrilla_id: usuario.cuadrilla_id,
                nombre_cuadrilla: usuario.nombre_cuadrilla
            }
        });

    } catch (error) {
        console.error("Error en login:", error.code || error.name);

        return res.status(500).json({
            success: false,
            message: "Error interno al iniciar sesión"
        });
    }
});

module.exports = router;