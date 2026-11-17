const trabajoRepository = require("../repositories/trabajo.repository");
const excelService = require("../services/excel.service");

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

const obtenerMisAsignaciones = async (req, res, next) => {
  try {
    const trabajador_id = req.usuario?.trabajador_id;
    const cuadrilla_id = req.usuario?.cuadrilla_id || req.query.cuadrilla_id;
    const { fecha } = req.query;

    const resultado = await trabajoRepository.obtenerMisAsignaciones({
      trabajador_id,
      cuadrilla_id,
      fecha
    });

    return res.json({
      success: true,
      ...resultado
    });
  } catch (error) {
    next(error);
  }
};

const sincronizarBatch = async (req, res, next) => {
  try {
    const { resultados } = req.body;
    if (!resultados || !Array.isArray(resultados)) {
      return res.status(400).json({
        success: false,
        message: "El campo 'resultados' debe ser un arreglo de resoluciones"
      });
    }

    const resultado = await trabajoRepository.sincronizarBatch({
      resultados,
      usuario_id: req.usuario?.id
    });

    return res.json(resultado);
  } catch (error) {
    next(error);
  }
};

const registrarEvidencia = async (req, res, next) => {
  try {
    const { id } = req.params;
    const archivo = req.file;

    if (!archivo) {
      return res.status(400).json({
        success: false,
        message: "Debe adjuntar un archivo en el campo 'foto'"
      });
    }

    const { tipo_evidencia, latitud, longitud, timestamp } = req.body;

    const resultado = await trabajoRepository.registrarEvidencia({
      trabajoId: id,
      tipoEvidencia: tipo_evidencia || "OTRO",
      archivo,
      latitud: latitud ? Number(latitud) : null,
      longitud: longitud ? Number(longitud) : null,
      timestamp,
      usuarioId: req.usuario?.id
    });

    return res.status(201).json({
      success: true,
      message: "Evidencia registrada correctamente",
      ...resultado
    });
  } catch (error) {
    if (error.status === 404) {
      return res.status(404).json({
        success: false,
        message: error.message
      });
    }
    next(error);
  }
};

module.exports = {
  obtenerTrabajos,
  asignarCuadrilla,
  asignarCuadrillaMasivo,
  obtenerCargaCuadrillas,
  exportarCierre,
  obtenerMisAsignaciones,
  sincronizarBatch,
  registrarEvidencia,
  // Alias de compatibilidad hacia atrás si algún script lo referenciaba
  obtenerTrabajadoresTrabajos: obtenerTrabajos
};
