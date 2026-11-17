const express = require("express");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const crypto = require("crypto");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  exportarCierre,
  obtenerMisAsignaciones,
  sincronizarBatch,
  registrarEvidencia
} = require("../controllers/trabajo.controller");

const router = express.Router();

const uploadDir = path.join(__dirname, "../../uploads/evidencias");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const uploadEvidencias = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname) || ".jpg";
      cb(null, `evidencia-${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`);
    }
  }),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

// Endpoints Móviles (ADR 0002 / Ticket 06)
router.get("/mis-asignaciones", verificarToken, obtenerMisAsignaciones);
router.post("/sincronizar-batch", verificarToken, sincronizarBatch);
router.post("/:id/evidencias", verificarToken, uploadEvidencias.single("foto"), registrarEvidencia);

// Endpoints Web y Generales
router.get("/exportar-cierre", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), exportarCierre);
router.get("/cuadrillas-carga", verificarToken, obtenerCargaCuadrillas);
router.put("/:id/cuadrilla", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrilla);
router.post("/asignar-masivo", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrillaMasivo);
router.get("/", verificarToken, obtenerTrabajos);

module.exports = router;
