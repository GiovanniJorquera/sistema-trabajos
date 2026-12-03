
const express = require("express");
const admin = require("../middleware/admin.middleware");
const pool = require("../config/database");

const router = express.Router();

// ======================================
// CUADRILLAS
// ======================================

// GET: consultar todas las cuadrillas
router.get("/cuadrillas", admin, async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                c.id,
                c.nombre,
                c.activa,
                c.created_at,
                COUNT(t.id) AS total_trabajadores
            FROM cuadrillas c
            LEFT JOIN trabajadores t
                ON t.cuadrilla_id = c.id
                AND t.activo = TRUE
            GROUP BY
                c.id,
                c.nombre,
                c.activa,
                c.created_at
            ORDER BY c.nombre ASC
        `);

        res.json({
            success: true,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        console.error("Operación de personal fallida", error.code || error.name);

        res.status(500).json({
            success: false,
            message: "Error al consultar las cuadrillas"
        });
    }
});

// POST: crear una cuadrilla
router.post(
    "/cuadrillas",
    admin,
    async (req, res) => {
    try {
        const { nombre } = req.body || {};

        if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "El nombre de la cuadrilla es obligatorio"
            });
        }

        const nombreLimpio = nombre.trim();

        const [existentes] = await pool.query(
            "SELECT id FROM cuadrillas WHERE nombre = ?",
            [nombreLimpio]
        );

        if (existentes.length > 0) {
            return res.status(409).json({
                success: false,
                message: "Ya existe una cuadrilla con ese nombre"
            });
        }

        const [result] = await pool.query(
            "INSERT INTO cuadrillas (nombre) VALUES (?)",
            [nombreLimpio]
        );

        res.status(201).json({
            success: true,
            message: "Cuadrilla creada correctamente",
            data: {
                id: result.insertId,
                nombre: nombreLimpio
            }
        });
    } catch (error) {
        console.error("Operación de personal fallida", error.code || error.name);

        res.status(500).json({
            success: false,
            message: "Error al crear la cuadrilla"
        });
    }
    }
);

// ======================================
// TRABAJADORES
// ======================================

// GET: consultar todos los trabajadores
router.get("/trabajadores", admin, async (req, res) => {
    try {
        const [rows] = await pool.query(`
            SELECT
                t.id,
                t.rut AS codigo,
                t.nombre,
                t.activo,
                t.cuadrilla_id,
                c.nombre AS cuadrilla
            FROM trabajadores t
            LEFT JOIN cuadrillas c
                ON c.id = t.cuadrilla_id
            ORDER BY t.nombre ASC
        `);

        res.json({
            success: true,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        console.error("Operación de personal fallida", error.code || error.name);

        res.status(500).json({
            success: false,
            message: "Error al consultar los trabajadores"
        });
    }
});

// POST: crear un trabajador
router.post(
    "/trabajadores",
    admin,
    async (req, res) => {
    try {
        const { codigo, nombre, cuadrilla_id } = req.body || {};

        if (typeof nombre !== "string" || !nombre.trim() || nombre.trim().length > 100) {
            return res.status(400).json({
                success: false,
                message: "El nombre es obligatorio"
            });
        }

        const nombreLimpio = nombre.trim();
        if (codigo != null && (typeof codigo !== "string" || codigo.trim().length > 20)) {
            return res.status(400).json({ success: false, message: "Código de Trabajador no válido" });
        }
        const codigoLimpio = codigo?.trim() || null;

        if (codigoLimpio) {
            const [existentes] = await pool.query(
                "SELECT id FROM trabajadores WHERE rut = ?",
                [codigoLimpio]
            );

            if (existentes.length > 0) {
                return res.status(409).json({
                    success: false,
                    message: "Ese código ya está registrado"
                });
            }
        }

        let cuadrillaId = cuadrilla_id ?? null;

        if (cuadrillaId !== null) {
            cuadrillaId = Number(cuadrillaId);

            if (!Number.isInteger(cuadrillaId) ||
                cuadrillaId <= 0) {
                return res.status(400).json({
                    success: false,
                    message: "El ID de cuadrilla no es válido"
                });
            }

            const [cuadrillas] = await pool.query(
                "SELECT id FROM cuadrillas WHERE id = ? AND activa = TRUE",
                [cuadrillaId]
            );

            if (cuadrillas.length === 0) {
                return res.status(400).json({
                    success: false,
                    message: "La cuadrilla no existe o está inactiva"
                });
            }
        }

        const [result] = await pool.query(
            `INSERT INTO trabajadores
                (rut, nombre, cuadrilla_id)
             VALUES (?, ?, ?)`,
            [codigoLimpio, nombreLimpio, cuadrillaId]
        );

        res.status(201).json({
            success: true,
            message: "Trabajador creado correctamente",
            data: {
                id: result.insertId,
                codigo: codigoLimpio,
                nombre: nombreLimpio,
                cuadrilla_id: cuadrillaId
            }
        });
    } catch (error) {
        console.error("Operación de personal fallida", error.code || error.name);

        res.status(500).json({
            success: false,
            message: "Error al crear el trabajador"
        });
    }
    }
);

module.exports = router;