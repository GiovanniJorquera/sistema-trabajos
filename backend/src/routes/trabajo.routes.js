const express = require("express");
const { permisos } = require("../middleware/permisos");
const multer = require("multer");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const { obtenerTrabajos, exportarTrabajosXlsx, exportarResumen } = require("../controllers/trabajo.controller");
const { cerrarTrabajoTerreno } = require("../controllers/cierre.controller");

const { obtenerCargaCuadrillas, asignarCuadrilla, asignarCuadrillaMasivo } = require("../controllers/despacho.controller");

const admin = require("../middleware/admin.middleware");
const router = express.Router();

const uploadEvidencia = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024, files: 1, fields: 24, fieldSize: 32 * 1024, parts: 26 }
});

router.get("/cuadrillas-carga", admin, obtenerCargaCuadrillas);
router.put("/:id/cuadrilla", admin, asignarCuadrilla);
router.post("/asignar-masivo", admin, asignarCuadrillaMasivo);
function validarConsulta(req, res, next) {
    if (Object.values(req.query).some(valor => typeof valor !== "string" || valor.length > 120) ||
        ["fecha_desde", "fecha_hasta"].some(campo => req.query[campo] && !/^\d{4}-\d{2}-\d{2}$/.test(req.query[campo]))) {
        return res.status(400).json({ success: false, message: "Filtros de Trabajos no válidos" });
    }
    next();
}

router.get("/", verificarToken, validarConsulta, obtenerTrabajos);
router.get("/exportar-resumen", verificarToken, permitirRoles(...permisos.coordinacion), validarConsulta, exportarResumen);
router.get("/exportar", verificarToken, permitirRoles(...permisos.coordinacion), validarConsulta, exportarTrabajosXlsx);
router.post(
    "/:id/cierre",
    verificarToken,
    permitirRoles(...permisos.cierreTerreno),
    uploadEvidencia.single("foto"),
    cerrarTrabajoTerreno
);

module.exports = router;
