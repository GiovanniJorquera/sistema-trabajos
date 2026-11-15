const express = require("express");
const multer = require("multer");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs/promises");
const importadorTrabajosService = require("../services/importador-trabajos.service");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");

const router = express.Router();

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, callback) => {
            callback(null, os.tmpdir());
        },
        filename: (_req, file, callback) => {
            callback(
                null,
                `import-${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname)}`
            );
        }
    }),
    limits: {
        fileSize: 100 * 1024 * 1024
    },
    fileFilter: (_req, file, callback) => {
        const nombre = file.originalname.toLowerCase();
        const valido = nombre.endsWith(".xlsx") || nombre.endsWith(".xls");

        if (!valido) {
            return callback(new Error("Solo se permiten archivos .xlsx o .xls"));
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
    async (req, res, next) => {
        let filePath;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Debes seleccionar un archivo Excel"
                });
            }

            filePath = req.file.path;
            const tipo = String(req.body.tipo || "LECTURA").trim().toUpperCase();

            const resultado = await importadorTrabajosService.importar({
                origen: filePath,
                nombreArchivo: req.file.originalname,
                tipo,
                usuarioId: req.usuario?.id
            });

            if (resultado.registrosValidos === 0) {
                return res.status(422).json(resultado.respuestaHttp);
            }

            return res.json(resultado.respuestaHttp);
        } catch (error) {
            console.error("Error en importación de archivo:", error);

            if (error.status === 400) {
                return res.status(400).json({
                    success: false,
                    message: error.message
                });
            }

            return res.status(500).json({
                success: false,
                message: error.message || "No se pudo guardar el archivo. Intenta nuevamente o contacta al administrador."
            });
        } finally {
            if (filePath) {
                try {
                    await fs.unlink(filePath);
                } catch (error) {
                    if (error.code !== "ENOENT") {
                        console.error("Error al eliminar archivo temporal:", error);
                    }
                }
            }
        }
    }
);

module.exports = router;
