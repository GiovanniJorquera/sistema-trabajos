const express = require("express");
const multer = require("multer");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const { obtenerTrabajos } = require("../controllers/trabajo.controller");
const { cerrarTrabajoTerreno } = require("../controllers/cierre.controller");

const router = express.Router();

const uploadEvidencia = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 15 * 1024 * 1024 }
});

router.get("/", verificarToken, obtenerTrabajos);
router.post(
    "/:id/cierre",
    verificarToken,
    permitirRoles("TRABAJADOR", "ADMIN"),
    uploadEvidencia.single("foto"),
    cerrarTrabajoTerreno
);

module.exports = router;