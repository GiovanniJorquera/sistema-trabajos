const express = require("express");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  exportarCierre
} = require("../controllers/trabajo.controller");

const router = express.Router();

router.get("/exportar-cierre", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), exportarCierre);
router.get("/", verificarToken, obtenerTrabajos);
router.get("/cuadrillas-carga", verificarToken, obtenerCargaCuadrillas);
router.put("/:id/cuadrilla", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrilla);
router.post("/asignar-masivo", verificarToken, permitirRoles("ADMIN", "OFICINA", "CONTADOR"), asignarCuadrillaMasivo);

module.exports = router;