const trabajoRepository = require("../repositories/trabajo.repository");

/**
 * Endpoint unificado para listar trabajos de manera paginada.
 * Atiende tanto peticiones de la interfaz Web (Oficina) como de la app Móvil (Android).
 */
const obtenerTrabajos = async (req, res) => {
  try {
    const { rol, trabajador_id } = req.usuario || {};
    const {
      vista,
      tipo,
      estado,
      resultado,
      fecha_desde,
      fecha_hasta,
      cuadrilla,
      busqueda,
      q,
      limit,
      offset
    } = req.query;

    const respuesta = await trabajoRepository.listarPaginado({
      usuario: { rol, trabajador_id },
      filtros: {
        vista,
        tipo,
        estado,
        resultado,
        fecha_desde,
        fecha_hasta,
        cuadrilla,
        busqueda: busqueda || q
      },
      paginacion: { limit, offset }
    });

    return res.json({
      success: true,
      ...respuesta
    });
  } catch (error) {
    if (error.status === 400 || error.status === 403) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }

    console.error("Error al consultar trabajos:", error);
    return res.status(500).json({
      success: false,
      message: "Error al consultar los trabajos"
    });
  }
};

module.exports = {
  obtenerTrabajos,
  // Alias de compatibilidad hacia atrás si algún script lo referenciaba
  obtenerTrabajadoresTrabajos: obtenerTrabajos
};
