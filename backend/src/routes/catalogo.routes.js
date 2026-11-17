const express = require("express");
const { verificarToken } = require("../middleware/auth.middleware");
const { obtenerMotivosFallo } = require("../controllers/catalogo.controller");

const router = express.Router();

router.get("/motivos-fallo", verificarToken, obtenerMotivosFallo);

module.exports = router;
