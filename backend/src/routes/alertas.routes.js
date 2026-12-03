const express = require("express");
const { permisos } = require("../middleware/permisos");
const { verificarToken, permitirRoles } = require("../middleware/auth.middleware");
const { obtenerAlertas, resolverAlerta } = require("../controllers/alertas.controller");

const router = express.Router();

router.use(verificarToken, permitirRoles(...permisos.coordinacion));

router.get("/", obtenerAlertas);
router.post("/:id/resolver", resolverAlerta);

module.exports = router;
