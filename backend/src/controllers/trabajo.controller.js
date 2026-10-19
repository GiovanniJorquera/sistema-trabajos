const pool = require("../config/database");
const { registrarAuditoria } = require("../utils/auditoria");

const obtenerTrabajos = async (req, res) => {
  try {
    const { rol, trabajador_id } = req.usuario;
    const { vista, fecha_desde, fecha_hasta, cuadrilla } = req.query;

    let sql = `
      SELECT
        t.id,
        t.cuenta_contrato,
        t.aviso,
        t.direccion,
        t.localidad,
        t.medidor,
        t.fecha,
        t.hora,
        t.tipo,
        t.accion,
        t.estado_plataforma,
        t.resultado,
        t.trabajador_id,
        c.id AS cuadrilla_id,
        c.nombre AS cuadrilla_nombre
      FROM trabajos t
      LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
      LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
      WHERE 1=1
    `;
    const params = [];

    if (rol === "TRABAJADOR") {
      if (!trabajador_id) {
        return res.status(403).json({
          success: false,
          message: "La cuenta no tiene un trabajador asociado"
        });
      }

      sql += " AND t.trabajador_id = ?";
      params.push(trabajador_id);
    } else if (rol === "OFICINA") {
      return res.status(403).json({
        success: false,
        message: "Permisos de oficina aún no configurados"
      });
    } else if (rol === "ADMIN") {
      if (cuadrilla) {
        sql += " AND (tr.nombre LIKE ? OR c.id = ? OR c.codigo = ?)";
        params.push(`%${cuadrilla}%`, cuadrilla, cuadrilla);
      }
    } else {
      return res.status(403).json({
        success: false,
        message: "Rol sin permisos de consulta"
      });
    }

    if (vista) {
      switch (vista.toUpperCase()) {
        case "CORTE":
          sql += " AND t.tipo = 'CORTE' AND t.resultado = 'COMPLETADO'";
          break;
        case "REPOSICION":
          sql += " AND t.tipo = 'REPOSICION' AND t.resultado = 'COMPLETADO'";
          break;
        case "FALLIDAS":
          sql += " AND t.resultado = 'FALLIDO'";
          break;
        case "PENDIENTES":
          sql += " AND t.resultado IN ('PENDIENTE', 'POR_REVISAR')";
          break;
        default:
          return res.status(400).json({
            success: false,
            message: "Vista no válida"
          });
      }
    }

    if (fecha_desde) {
      sql += " AND t.fecha >= ?";
      params.push(fecha_desde);
    }

    if (fecha_hasta) {
      sql += " AND t.fecha <= ?";
      params.push(fecha_hasta);
    }

    sql += " ORDER BY t.fecha DESC, t.hora DESC LIMIT 250";

    const [rows] = await pool.query(sql, params);

    return res.json({
      success: true,
      total: rows.length,
      data: rows
    });
  } catch (error) {
    console.error("Error al consultar trabajos:", error);

    res.status(500).json({
      success: false,
      message: "Error al consultar los trabajos"
    });
  }
};

const obtenerTrabajadoresTrabajos = async (req, res) => {
  try {
    const { rol, trabajador_id } = req.usuario;
    const { tipo, resultado, fecha_desde, fecha_hasta } = req.query;

    let sql = `
      SELECT 
        t.id,
        t.cuenta_contrato,
        t.aviso,
        t.direccion,
        t.localidad,
        t.medidor,
        t.fecha,
        t.hora,
        t.tipo,
        t.accion,
        t.resultado,
        t.estado_plataforma,
        t.trabajador_id,
        c.nombre AS cuadrilla_nombre
      FROM trabajos t
      LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (rol === "TRABAJADOR") {
      if (!trabajador_id) {
        return res.status(403).json({
          success: false,
          message: "La cuenta no tiene un trabajador asociado"
        });
      }

      sql += " AND t.trabajador_id = ?";
      params.push(trabajador_id);
    } else if (rol === "OFICINA") {
      return res.status(403).json({
        success: false,
        message: "Permisos de oficina aún no configurados"
      });
    } else if (rol !== "ADMIN") {
      return res.status(403).json({
        success: false,
        message: "Rol sin permisos de consulta"
      });
    }

    if (tipo) {
      sql += " AND t.tipo = ?";
      params.push(tipo.toUpperCase());
    }
    if (resultado) {
      sql += " AND t.resultado = ?";
      params.push(resultado.toUpperCase());
    }
    if (fecha_desde) {
      sql += " AND t.fecha >= ?";
      params.push(fecha_desde);
    }
    if (fecha_hasta) {
      sql += " AND t.fecha <= ?";
      params.push(fecha_hasta);
    }

    sql += ` ORDER BY t.fecha DESC, t.hora DESC LIMIT 200`;

    const [rows] = await pool.query(sql, params);

    return res.json({ success: true, total: rows.length, data: rows });
  } catch (error) {
    console.error("Error al consultar trabajos:", error);
    return res.status(500).json({
      success: false,
      message: "Error al consultar trabajos"
    });
  }
};

/**
 * Calcular las ganancias asignadas a la cuadrilla según trabajos completados y tarifas vigentes
 */
const calcularGanancias = async (req, res) => {
  try {
    const { rol, cuadrilla_id } = req.usuario;
    let targetCuadrilla = req.query.cuadrilla_id || cuadrilla_id;

    if (rol === "TRABAJADOR") {
      targetCuadrilla = cuadrilla_id; // Un trabajador no puede consultar ganancias de otras cuadrillas
    }

    if (!targetCuadrilla) {
      return res.status(400).json({ success: false, message: "Debe especificar una cuadrilla" });
    }

    const query = `
      SELECT 
        t.tipo,
        COUNT(t.id) AS total_completados,
        COALESCE(tar.monto_por_trabajo, 0) AS tarifa_unitaria,
        (COUNT(t.id) * COALESCE(tar.monto_por_trabajo, 0)) AS subtotal_ganancia
      FROM trabajos t
      LEFT JOIN tarifas tar ON t.tipo = tar.tipo
      WHERE t.cuadrilla_id = ? AND t.resultado = 'COMPLETADO'
      GROUP BY t.tipo, tar.monto_por_trabajo
    `;

    const [filas] = await pool.query(query, [targetCuadrilla]);

    const totalGeneral = filas.reduce((acc, f) => acc + Number(f.subtotal_ganancia), 0);

    res.json({
      success: true,
      cuadrilla_id: Number(targetCuadrilla),
      total_ganancia: totalGeneral,
      desglose: filas
    });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error al calcular ganancias", error: error.message });
  }
};

module.exports = {
  obtenerTrabajos,
  obtenerTrabajadoresTrabajos,
  calcularGanancias
};