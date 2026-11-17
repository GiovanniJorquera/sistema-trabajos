const trabajoRepository = require("../repositories/trabajo.repository");
const excelService = require("../services/excel.service");
const trabajoSyncService = require("../services/trabajo-sync.service");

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

/**
 * Exporta la planilla oficial de cierre diario en formato Excel (.xlsx).
 * Concilia datos de la distribuidora con la rendición ejecutada en terreno.
 */
const exportarCierre = async (req, res) => {
  try {
    const { fecha, tipo, alcance, cuadrilla_id } = req.query;
    const fechaConsulta = (fecha && fecha !== "TODAS") ? fecha : null;

    const registros = await trabajoRepository.obtenerParaCierreDiario({
      fecha: fechaConsulta,
      tipo,
      alcance: alcance || "EJECUTADOS",
      cuadrilla_id
    });

    const fechaNombre = fechaConsulta || new Date().toISOString().slice(0, 10);
    const buffer = excelService.generarExcelCierre(registros, {
      fecha: fechaNombre,
      tipo,
      alcance
    });

    const filename = `cierre_operaciones_${fechaNombre}.xlsx`;

    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
    res.setHeader("Cache-Control", "no-cache");
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Error al generar planilla de cierre:", error);
    return res.status(500).json({
      success: false,
      message: "Error al generar archivo Excel de cierre"
    });
  }
};

const obtenerMotivosFallo = async (req, res) => {
  try {
    const data = await trabajoSyncService.listarMotivosFallo(req.query.ambito);
    return res.json({
      success: true,
      total: data.length,
      data
    });
  } catch (error) {
    if (error.status === 400) {
      return res.status(400).json({ success: false, message: error.message });
    }
    console.error("Error al consultar motivos de fallo:", error);
    return res.status(500).json({
      success: false,
      message: "Error al consultar los motivos de fallo"
    });
  }
};

const obtenerMisAsignaciones = async (req, res) => {
  try {
    const data = await trabajoSyncService.listarMisAsignaciones(
      req.usuario,
      req.query.incluir_ejecutados
    );
    return res.json({
      success: true,
      total: data.length,
      data
    });
  } catch (error) {
    if (error.status === 400 || error.status === 403) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("Error al consultar asignaciones del usuario:", error);
    return res.status(500).json({
      success: false,
      message: "Error al consultar las asignaciones"
    });
  }
};

const sincronizarTrabajosBatch = async (req, res) => {
  try {
    const resultado = await trabajoSyncService.sincronizarBatch(
      req.usuario,
      req.body?.resultados,
      req.ip
    );
    return res.json({
      success: true,
      ...resultado
    });
  } catch (error) {
    if ([400, 403, 404].includes(error.status)) {
      return res.status(error.status).json({
        success: false,
        message: error.message
      });
    }
    console.error("Error al sincronizar trabajos desde móvil:", error);
    return res.status(500).json({
      success: false,
      message: "Error al sincronizar los trabajos"
    });
  }
};

module.exports = {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  exportarCierre,
  obtenerMotivosFallo,
  obtenerMisAsignaciones,
  sincronizarTrabajosBatch,
  // Alias de compatibilidad hacia atrás si algún script lo referenciaba
  obtenerTrabajadoresTrabajos: obtenerTrabajos
};
