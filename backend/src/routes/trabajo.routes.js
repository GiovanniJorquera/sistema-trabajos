const express = require("express");
const { verificarToken } = require("../middleware/auth.middleware");
const { obtenerTrabajos } = require("../controllers/trabajo.controller");

const router = express.Router();

router.get("/", verificarToken, obtenerTrabajos);

module.exports = router;