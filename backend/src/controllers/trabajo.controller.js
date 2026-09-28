const pool = require("../config/database");
const { registrarAuditoria } = require("../utils/auditoria");

/**
 * Obtener trabajos aplicando filtro por cuadrilla para terreno y vista global para administración
 */
const obtenerTrabajadoresTrabajos = async (req, res) => {
  try {
    const { rol, cuadrilla_id } = req.usuario;
    const { tipo, resultado, fecha_desde, fecha_hasta } = req.query;

    let sql = `
      SELECT 
        t.id, t.cuenta_contrato, t.aviso, t.fecha, t.hora, 
        t.tipo, t.accion, t.resultado, t.estado_plataforma,
        c.nombre AS cuadrilla_nombre
      FROM trabajos t
      LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
      WHERE 1=1
    `;
    const params = [];

    // REGLA DE FILTRO INDIVIDUAL / POR CUADRILLA
    if (rol === "TRABAJADOR") {
      if (!cuadrilla_id) {
        return res.status(400).json({
          success: false,
          message: "El usuario trabajador no tiene una cuadrilla asignada"
        });
      }
      sql += ` AND t.cuadrilla_id = ?`;
      params.push(cuadrilla_id);
    }

    // Filtros opcionales de búsqueda
    if (tipo) {
      sql += ` AND t.tipo = ?`;
      params.push(tipo.toUpperCase());
    }
    if (resultado) {
      sql += ` AND t.resultado = ?`;
      params.push(resultado.toUpperCase());
    }
    if (fecha_desde && fecha_hasta) {
      sql += ` AND t.fecha BETWEEN ? AND ?`;
      params.push(fecha_desde, fecha_hasta);
    }

    sql += ` ORDER BY t.fecha DESC, t.hora DESC LIMIT 200`;

    const [rows] = await pool.query(sql, params);

    res.json({ success: true, total: rows.length, data: rows });
  } catch (error) {
    res.status(500).json({ success: false, message: "Error al consultar trabajos", error: error.message });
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

module.exports = { obtenerTrabajadoresTrabajos, calcularGanancias };