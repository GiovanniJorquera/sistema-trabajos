const { verificarToken, permitirRoles } = require("./auth.middleware");
const { permisos } = require("./permisos");

module.exports = [verificarToken, permitirRoles(...permisos.administracion)];
