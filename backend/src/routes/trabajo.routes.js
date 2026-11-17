const express = require("express");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  exportarCierre,
  obtenerMotivosFallo,
  obtenerMisAsignaciones,
  sincronizarTrabajosBatch
} = require("../controllers/trabajo.controller");

const router = express.Router();

router.get("/exportar-cierre", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), exportarCierre);
router.get("/motivos-fallo", verificarToken, obtenerMotivosFallo);
router.get("/mis-asignaciones", verificarToken, obtenerMisAsignaciones);
router.post("/sincronizar-batch", verificarToken, sincronizarTrabajosBatch);
router.get("/", verificarToken, obtenerTrabajos);
router.get("/cuadrillas-carga", verificarToken, obtenerCargaCuadrillas);
router.put("/:id/cuadrilla", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrilla);
router.post("/asignar-masivo", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrillaMasivo);

module.exports = router;