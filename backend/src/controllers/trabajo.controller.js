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

const asignarCuadrilla = async (req, res) => {
  try {
    const { id } = req.params;
    const { cuadrilla_id } = req.body;
    const usuarioId = req.usuario?.id || null;

    if (cuadrilla_id !== null && cuadrilla_id !== undefined && (!Number.isSafeInteger(Number(cuadrilla_id)) || Number(cuadrilla_id) <= 0)) {
      return res.status(400).json({
        success: false,
        message: "El parámetro cuadrilla_id debe ser un número entero válido o null"
      });
    }

    const trabajo = await trabajoRepository.asignarCuadrilla(id, cuadrilla_id, usuarioId);

    return res.json({
      success: true,
      message: "Cuadrilla asignada correctamente al trabajo",
      data: trabajo
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }
    console.error("Error al asignar cuadrilla a trabajo:", error);
    return res.status(500).json({
      success: false,
      message: "Error interno al asignar cuadrilla"
    });
  }
};

const asignarCuadrillaMasivo = async (req, res) => {
  try {
    const { trabajo_ids, cuadrilla_id } = req.body;
    const usuarioId = req.usuario?.id || null;

    if (cuadrilla_id !== null && cuadrilla_id !== undefined && (!Number.isSafeInteger(Number(cuadrilla_id)) || Number(cuadrilla_id) <= 0)) {
      return res.status(400).json({
        success: false,
        message: "El parámetro cuadrilla_id debe ser un número entero válido o null"
      });
    }

    const resultado = await trabajoRepository.asignarCuadrillaMasivo(trabajo_ids, cuadrilla_id, usuarioId);

    return res.json({
      success: true,
      message: `${resultado.total_actualizados} trabajos despachados/asignados correctamente`,
      data: resultado
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }
    console.error("Error al despachar masivamente trabajos:", error);
    return res.status(500).json({
      success: false,
      message: "Error interno al despachar trabajos masivamente"
    });
  }
};

const obtenerCargaCuadrillas = async (_req, res) => {
  try {
    const cuadrillas = await trabajoRepository.obtenerCargaCuadrillas();
    return res.json({
      success: true,
      total: cuadrillas.length,
      data: cuadrillas
    });
  } catch (error) {
    console.error("Error al obtener carga de cuadrillas:", error);
    return res.status(500).json({
      success: false,
      message: "Error al consultar carga de cuadrillas"
    });
  }
};

module.exports = {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  // Alias de compatibilidad hacia atrás si algún script lo referenciaba
  obtenerTrabajadoresTrabajos: obtenerTrabajos
};
