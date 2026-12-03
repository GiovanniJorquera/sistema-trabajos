const express = require("express");
const path = require("node:path");
const { verificarToken } = require("../middleware/auth.middleware");
const pool = require("../config/database");
const { permisos, trabajoEnAlcance } = require("../middleware/permisos");
const { archivoEvidenciaLegible } = require("../services/evidencias.service");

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

    // Se valida la asociación persistida. El nombre del archivo no acredita su alcance.
    const [trabajos] = await pool.execute(
        "SELECT t.trabajador_id, t.cuadrilla_id FROM lecturas_ocr lo JOIN trabajos t ON t.id = lo.trabajo_id WHERE lo.foto_url = ? AND CAST(lo.foto_url AS BINARY) = CAST(? AS BINARY) LIMIT 2",
        [periodo + "/" + archivo, periodo + "/" + archivo]
    );
    const trabajo = trabajos.length === 1 ? trabajos[0] : null;
    if (!trabajo || (!permisos.coordinacion.includes(req.usuario.rol) && !trabajoEnAlcance(req.usuario, trabajo))) {
        return res.status(404).json({ success: false, message: "Evidencia no encontrada" });
    }

    const ruta = await archivoEvidenciaLegible(periodo + "/" + archivo);
    if (!ruta) return res.status(404).json({ success: false, message: "Evidencia no encontrada" });
    res.set("Cache-Control", "private, no-store");
    return res.sendFile(path.basename(ruta), { root: path.dirname(ruta), cacheControl: false });
});

module.exports = router;
