const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../config/database");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");

const router = express.Router();

const ROLES_VALIDOS = ["ADMIN", "CONTADOR", "TRABAJADOR", "OFICINA"];

// GET /api/usuarios - Listar todos los usuarios
router.get("/", verificarToken, permitirRoles("ADMIN"), async (_req, res, next) => {
    try {
        const [usuarios] = await pool.query(`
            SELECT
                u.id,
                u.nombre_usuario,
                u.rol,
                u.activo,
                u.trabajador_id,
                u.created_at,
                t.nombre AS trabajador_nombre,
                t.rut AS trabajador_rut,
                c.id AS cuadrilla_id,
                c.nombre AS cuadrilla_nombre
            FROM usuarios u
            LEFT JOIN trabajadores t ON t.id = u.trabajador_id
            LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
            ORDER BY u.id DESC
        `);

        res.json({
            success: true,
            total: usuarios.length,
            data: usuarios
        });
    } catch (error) {
        next(error);
    }
});

// POST /api/usuarios - Crear nuevo usuario
router.post("/", verificarToken, permitirRoles("ADMIN"), async (req, res, next) => {
    try {
        const { nombre_usuario, password, rol, trabajador_id, activo } = req.body;

        if (!nombre_usuario || !password || !rol) {
            return res.status(400).json({
                success: false,
                message: "Nombre de usuario, contraseña y rol son obligatorios."
            });
        }

        const rolNormalizado = rol.toUpperCase().trim();
        if (!ROLES_VALIDOS.includes(rolNormalizado)) {
            return res.status(400).json({
                success: false,
                message: `Rol no válido. Permitidos: ${ROLES_VALIDOS.join(", ")}`
            });
        }

        // Verificar si el nombre_usuario ya existe
        const [existente] = await pool.query(
            "SELECT id FROM usuarios WHERE nombre_usuario = ? LIMIT 1",
            [nombre_usuario.trim()]
        );
        if (existente.length > 0) {
            return res.status(400).json({
                success: false,
                message: `El usuario '${nombre_usuario.trim()}' ya existe en el sistema.`
            });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const [resultado] = await pool.query(
            `INSERT INTO usuarios (nombre_usuario, password_hash, rol, trabajador_id, activo)
             VALUES (?, ?, ?, ?, ?)`,
            [
                nombre_usuario.trim(),
                passwordHash,
                rolNormalizado,
                trabajador_id ? Number(trabajador_id) : null,
                activo !== undefined ? Boolean(activo) : true
            ]
        );

        res.status(201).json({
            success: true,
            message: "Usuario creado exitosamente.",
            data: {
                id: resultado.insertId,
                nombre_usuario: nombre_usuario.trim(),
                rol: rolNormalizado,
                trabajador_id: trabajador_id ? Number(trabajador_id) : null,
                activo: activo !== undefined ? Boolean(activo) : true
            }
        });
    } catch (error) {
        next(error);
    }
});

// PUT /api/usuarios/:id - Actualizar datos del usuario
router.put("/:id", verificarToken, permitirRoles("ADMIN"), async (req, res, next) => {
    try {
        const { id } = req.params;
        const { nombre_usuario, rol, trabajador_id, activo, password } = req.body;

        const [usuarios] = await pool.query("SELECT id FROM usuarios WHERE id = ? LIMIT 1", [id]);
        if (usuarios.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Usuario no encontrado."
            });
        }

        const updates = [];
        const params = [];

        if (nombre_usuario) {
            // Verificar unicidad
            const [duplicados] = await pool.query(
                "SELECT id FROM usuarios WHERE nombre_usuario = ? AND id != ? LIMIT 1",
                [nombre_usuario.trim(), id]
            );
            if (duplicados.length > 0) {
                return res.status(400).json({
                    success: false,
                    message: `El nombre '${nombre_usuario.trim()}' ya está en uso por otro usuario.`
                });
            }
            updates.push("nombre_usuario = ?");
            params.push(nombre_usuario.trim());
        }

        if (rol) {
            const rolNorm = rol.toUpperCase().trim();
            if (!ROLES_VALIDOS.includes(rolNorm)) {
                return res.status(400).json({
                    success: false,
                    message: `Rol no válido. Permitidos: ${ROLES_VALIDOS.join(", ")}`
                });
            }
            updates.push("rol = ?");
            params.push(rolNorm);
        }

        if (trabajador_id !== undefined) {
            updates.push("trabajador_id = ?");
            params.push(trabajador_id ? Number(trabajador_id) : null);
        }

        if (activo !== undefined) {
            updates.push("activo = ?");
            params.push(Boolean(activo));
        }

        if (password && password.trim()) {
            const salt = await bcrypt.genSalt(10);
            const hash = await bcrypt.hash(password.trim(), salt);
            updates.push("password_hash = ?");
            params.push(hash);
        }

        if (updates.length > 0) {
            params.push(id);
            await pool.query(
                `UPDATE usuarios SET ${updates.join(", ")} WHERE id = ?`,
                params
            );
        }

        res.json({
            success: true,
            message: "Usuario actualizado correctamente."
        });
    } catch (error) {
        next(error);
    }
});

// PATCH /api/usuarios/:id/estado - Activar / Desactivar cuenta
router.patch("/:id/estado", verificarToken, permitirRoles("ADMIN"), async (req, res, next) => {
    try {
        const { id } = req.params;
        const { activo } = req.body;

        if (activo === undefined) {
            return res.status(400).json({
                success: false,
                message: "Debes especificar el campo activo (true/false)."
            });
        }

        await pool.query("UPDATE usuarios SET activo = ? WHERE id = ?", [Boolean(activo), id]);

        res.json({
            success: true,
            message: `Cuenta de usuario ${Boolean(activo) ? "activada" : "desactivada"} exitosamente.`
        });
    } catch (error) {
        next(error);
    }
});

module.exports = router;
