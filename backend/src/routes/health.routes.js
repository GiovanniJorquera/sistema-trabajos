const express = require("express");
const pool = require("../config/database");
const { verificarToken } = require("../middleware/auth.middleware");
const { registrarErrorInterno } = require("../middleware/errores-internos");

const router = express.Router();

router.get("/", (req, res) => {
    res.json({
        success: true,
        message: "API funcionando correctamente",
        ...(process.env.DB_READ_ONLY === "true" && { modo: "solo_lectura" })
    });
});

router.get("/privado", verificarToken, (req, res) => {
    res.json({
        success: true,
        usuario: req.usuario
    });
});

router.get("/db", async (req, res) => {
    try {
        const [rows] = await pool.query(
            "SELECT 1 AS conexion"
        );

        res.json({
            success: true,
            message: "Conexión con MySQL correcta",
            database: rows[0]
        });
    } catch (error) {
        registrarErrorInterno(req, "health.db", error);

        res.status(500).json({
            success: false,
            message: "No se pudo conectar con la base de datos"
        });
    }
});

module.exports = router;
