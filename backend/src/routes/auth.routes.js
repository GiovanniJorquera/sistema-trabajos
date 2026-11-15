
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const pool = require("../config/database");

const router = express.Router();

router.post("/login", async (req, res) => {
    try {
        const { nombre_usuario, password } = req.body;

        if (!nombre_usuario || !password) {
            return res.status(400).json({
                success: false,
                message: "Ingresa usuario y contraseña"
            });
        }

        const [usuarios] = await pool.execute(
            `SELECT
                u.id,
                u.trabajador_id,
                u.nombre_usuario,
                u.password_hash,
                u.rol,
                u.activo,
                t.nombre AS nombre_trabajador,
                t.cuadrilla_id,
                c.nombre AS nombre_cuadrilla
             FROM usuarios u
             LEFT JOIN trabajadores t
                ON t.id = u.trabajador_id
             LEFT JOIN cuadrillas c
                ON c.id = t.cuadrilla_id
             WHERE u.nombre_usuario = ?
             LIMIT 1`,
            [nombre_usuario]
        );

        if (usuarios.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Usuario o contraseña incorrectos"
            });
        }

        const usuario = usuarios[0];

        if (!usuario.activo) {
            return res.status(403).json({
                success: false,
                message: "La cuenta está desactivada"
            });
        }

        const passwordValida = await bcrypt.compare(
            password,
            usuario.password_hash
        );

        if (!passwordValida) {
            return res.status(401).json({
                success: false,
                message: "Usuario o contraseña incorrectos"
            });
        }

        const token = jwt.sign(
            {
                id: usuario.id,
                rol: usuario.rol,
                cuadrilla_id: usuario.cuadrilla_id,
                trabajador_id: usuario.trabajador_id
            },
            process.env.JWT_SECRET,
            {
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
                nombre_cuadrilla: usuario.nombre_cuadrilla || null
            }
        });

    } catch (error) {
        console.error("Error en login:", error);

        return res.status(500).json({
            success: false,
            message: "Error interno al iniciar sesión"
        });
    }
});

module.exports = router;