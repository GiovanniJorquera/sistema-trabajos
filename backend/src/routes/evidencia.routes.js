const express = require("express");
const fs = require("node:fs");
const path = require("node:path");
const { verificarToken } = require("../middleware/auth.middleware");
const { getUploadsDir } = require("../services/evidencias.service");

const router = express.Router();

const PERIODO_REGEX = /^\d{6}$/;
const ARCHIVO_SEGURO_REGEX = /^[a-zA-Z0-9._-]+$/;

router.get("/:periodo/:archivo", verificarToken, async (req, res) => {
    const { periodo, archivo } = req.params;

    if (
        !PERIODO_REGEX.test(periodo) ||
        !ARCHIVO_SEGURO_REGEX.test(archivo) ||
        archivo.includes("..")
    ) {
        return res.status(400).json({
            success: false,
            message: "Ruta de evidencia no válida"
        });
    }

    const uploadsDir = getUploadsDir();
    const rutaArchivo = path.resolve(uploadsDir, periodo, archivo);

    if (!rutaArchivo.startsWith(uploadsDir + path.sep)) {
        return res.status(400).json({
            success: false,
            message: "Ruta de evidencia no válida"
        });
    }

    try {
        await fs.promises.access(rutaArchivo, fs.constants.R_OK);
        return res.sendFile(rutaArchivo);
    } catch {
        return res.status(404).json({
            success: false,
            message: "Evidencia no encontrada"
        });
    }
});

module.exports = router;
