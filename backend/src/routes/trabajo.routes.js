const express = require("express");
const multer = require("multer");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const { obtenerTrabajos, exportarTrabajosXlsx, exportarResumen } = require("../controllers/trabajo.controller");
const { cerrarTrabajoTerreno } = require("../controllers/cierre.controller");

const { obtenerCargaCuadrillas, asignarCuadrilla, asignarCuadrillaMasivo } = require("../controllers/despacho.controller");

const admin = require("../middleware/admin.middleware");
const router = express.Router();

const uploadEvidencia = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }
});

router.get("/cuadrillas-carga", admin, obtenerCargaCuadrillas);
router.put("/:id/cuadrilla", admin, asignarCuadrilla);
router.post("/asignar-masivo", admin, asignarCuadrillaMasivo);
router.get("/", verificarToken, obtenerTrabajos);
router.get("/exportar-resumen", verificarToken, permitirRoles("ADMIN", "OFICINA"), exportarResumen);
router.get("/exportar", verificarToken, permitirRoles("ADMIN", "OFICINA"), exportarTrabajosXlsx);
router.post(
    "/:id/cierre",
    verificarToken,
    permitirRoles("TRABAJADOR", "ADMIN"),
    uploadEvidencia.single("foto"),
    cerrarTrabajoTerreno
);

module.exports = router;
