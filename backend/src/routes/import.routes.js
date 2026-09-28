
const express = require("express");
const multer = require("multer");
const { procesarExcel } = require("../services/excel.service");
const {
    verificarToken,
    permitirRoles
} = require("../middleware/auth.middleware");

const router = express.Router();

const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 10 * 1024 * 1024
    },
    fileFilter: (req, file, callback) => {
        const nombre = file.originalname.toLowerCase();

        const valido =
            nombre.endsWith(".xlsx") ||
            nombre.endsWith(".xls");

        if (!valido) {
            return callback(
                new Error("Solo se permiten archivos .xlsx o .xls")
            );
        }

        callback(null, true);
    }
});

router.post(
    "/preview",
    verificarToken,
    permitirRoles("ADMIN"),
    (req, res, next) => {
        upload.single("archivo")(req, res, error => {
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: error.message
                });
            }

            next();
        });
    },
    (req, res) => {
        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Debes seleccionar un archivo Excel"
                });
            }

            const tipo = String(req.body.tipo || "")
                .trim()
                .toUpperCase();

            const resultado = procesarExcel(
                req.file.buffer,
                tipo
            );

            res.json({
                success: true,
                message: "Archivo procesado en modo de prueba",
                archivo: req.file.originalname,
                tipo,
                ...resultado
            });
        } catch (error) {
            res.status(400).json({
                success: false,
                message: error.message
            });
        }
    }
);

module.exports = router;