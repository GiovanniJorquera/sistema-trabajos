const XLSX = require("xlsx");
const pool = require("../config/database");
const { permisos, alcanceTrabajador } = require("../middleware/permisos");
const { registrarAuditoria } = require("../utils/auditoria");

const TIPOS_TRABAJO_VALIDOS = new Set(["CORTE", "REPOSICION", "LECTURA"]);
// Los lotes históricos guardaron el día de Excel como texto. La proyección conserva el dato original.
const FECHA_TRABAJO = "(CASE WHEN t.fecha REGEXP '^[0-9]{5}$' THEN " +
  "DATE_FORMAT(DATE_ADD('1899-12-30', INTERVAL CAST(t.fecha AS UNSIGNED) DAY), '%Y-%m-%d') ELSE t.fecha END)";

/**
 * Construye el fragmento SQL y parámetros de visibilidad por rol para consultas de trabajos.
 */
function construirFiltroVisibilidadTrabajos(usuario, { cuadrilla } = {}) {
  const { rol } = usuario;

  if (rol === "TRABAJADOR") {
    const alcance = alcanceTrabajador(usuario);
    if (!alcance) {
      return { error: { status: 403, message: "La cuenta no tiene un trabajador asociado" } };
    }
    const { trabajadorId: trabajador_id, cuadrillaId: cuadrilla_id } = alcance;
    if (cuadrilla_id) {
      return {
        sql: " AND (t.trabajador_id = ? OR t.cuadrilla_id = ?)",
        params: [trabajador_id, cuadrilla_id]
      };
    }
    return {
      sql: " AND t.trabajador_id = ?",
      params: [trabajador_id]
    };
  }

  if (rol === "OFICINA") {
    return { error: { status: 403, message: "Permisos de oficina aún no configurados" } };
  }

  if (permisos.consultaGlobalTrabajos.includes(rol)) {
    if (cuadrilla) {
      return {
        sql: " AND (tr.nombre LIKE ? OR c.nombre LIKE ? OR c.id = ? OR c.codigo = ?)",
        params: [`%${cuadrilla}%`, `%${cuadrilla}%`, cuadrilla, cuadrilla]
      };
    }
    return { sql: "", params: [] };
  }

  return { error: { status: 403, message: "Rol sin permisos de consulta" } };
}

const obtenerTrabajos = async (req, res) => {
  try {
    const { rol, trabajador_id, cuadrilla_id } = req.usuario;
    const { vista, fecha_desde, fecha_hasta, cuadrilla, tipo, busqueda, resultado } = req.query;
    const limit = req.query.limit === undefined ? 250 : Number(req.query.limit);
    const offset = req.query.offset === undefined ? 0 : Number(req.query.offset);

    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 1000 ||
      !Number.isSafeInteger(offset) ||
      offset < 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Los parámetros de paginación no son válidos"
      });
    }

    let sql = `
      SELECT
        t.id,
        t.cuenta_contrato,
        t.aviso,
        COALESCE(
          NULLIF(TRIM(t.direccion), ''),
          (
            SELECT NULLIF(TRIM(t2.direccion), '')
            FROM trabajos t2
            WHERE t2.cuenta_contrato = t.cuenta_contrato
              AND NULLIF(TRIM(t2.direccion), '') IS NOT NULL
            ORDER BY (t2.tipo = 'LECTURA') DESC, t2.id DESC
            LIMIT 1
          )
        ) AS direccion,
        COALESCE(
          NULLIF(TRIM(t.localidad), ''),
          (
            SELECT NULLIF(TRIM(t2.localidad), '')
            FROM trabajos t2
            WHERE t2.cuenta_contrato = t.cuenta_contrato
              AND NULLIF(TRIM(t2.localidad), '') IS NOT NULL
            ORDER BY (t2.tipo = 'LECTURA') DESC, t2.id DESC
            LIMIT 1
          )
        ) AS localidad,
        COALESCE(
          NULLIF(TRIM(t.medidor), ''),
          (
            SELECT NULLIF(TRIM(t2.medidor), '')
            FROM trabajos t2
            WHERE t2.cuenta_contrato = t.cuenta_contrato
              AND NULLIF(TRIM(t2.medidor), '') IS NOT NULL
            ORDER BY (t2.tipo = 'LECTURA') DESC, t2.id DESC
            LIMIT 1
          )
        ) AS medidor,
        ${FECHA_TRABAJO} AS fecha,
        t.hora,
        t.tipo,
        t.accion,
        t.estado_plataforma,
        t.resultado,
        t.trabajador_id,
        tr.nombre AS trabajador_nombre,
        c.id AS cuadrilla_id,
        c.nombre AS cuadrilla_nombre
      FROM trabajos t
      LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
      LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
      WHERE 1=1
    `;
    const params = [];

    const visibilidad = construirFiltroVisibilidadTrabajos(req.usuario, { cuadrilla });
    if (visibilidad.error) {
      return res.status(visibilidad.error.status).json({
        success: false,
        message: visibilidad.error.message
      });
    }
    sql += visibilidad.sql;
    params.push(...visibilidad.params);

    if (tipo) {
      const tipoNorm = String(tipo).trim().toUpperCase();
      if (!TIPOS_TRABAJO_VALIDOS.has(tipoNorm)) {
        return res.status(400).json({
          success: false,
          message: "Tipo de trabajo no válido"
        });
      }
      sql += " AND t.tipo = ?";
      params.push(tipoNorm);
    }

    if (fecha_desde) {
      sql += ` AND ${FECHA_TRABAJO} >= ?`;
      params.push(fecha_desde);
    }

    if (fecha_hasta) {
      sql += ` AND ${FECHA_TRABAJO} <= ?`;
      params.push(fecha_hasta);
    }

    if (busqueda !== undefined) {
      if (typeof busqueda !== "string" || busqueda.length > 120) {
        return res.status(400).json({ success: false, message: "Búsqueda no válida" });
      }
      if (busqueda.trim()) {
        const term = '%' + busqueda.trim().replace(/[!%_]/g, caracter => '!' + caracter) + '%';
        sql += " AND (t.aviso LIKE ? ESCAPE '!' OR t.cuenta_contrato LIKE ? ESCAPE '!' OR t.direccion LIKE ? ESCAPE '!' OR c.nombre LIKE ? ESCAPE '!')";
        params.push(term, term, term, term);
      }
    }

    if (resultado !== undefined) {
      if (!["PENDIENTE", "POR_REVISAR", "COMPLETADO", "FALLIDO"].includes(resultado)) {
        return res.status(400).json({ success: false, message: "Resultado no válido" });
      }
      sql += " AND t.resultado = ?";
      params.push(resultado);
    }

    const baseWhereClause = sql.slice(sql.indexOf("WHERE 1=1"));
    const baseParams = [...params];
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

    const [countRows] = await pool.query(
      `
        SELECT
          COUNT(*) AS total_general,
          COALESCE(SUM(CASE WHEN t.resultado IN ('PENDIENTE', 'POR_REVISAR') THEN 1 ELSE 0 END), 0) AS pendientes,
          COALESCE(SUM(CASE WHEN t.tipo = 'CORTE' AND t.resultado = 'COMPLETADO' THEN 1 ELSE 0 END), 0) AS corte,
          COALESCE(SUM(CASE WHEN t.tipo = 'REPOSICION' AND t.resultado = 'COMPLETADO' THEN 1 ELSE 0 END), 0) AS reposicion,
          COALESCE(SUM(CASE WHEN t.resultado = 'FALLIDO' THEN 1 ELSE 0 END), 0) AS fallidas
        FROM trabajos t
        LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
        LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
        ${baseWhereClause}
      `,
      baseParams
    );
    const conteos = {
      ALL: Number(countRows[0].total_general || 0),
      PENDIENTES: Number(countRows[0].pendientes),
      CORTE: Number(countRows[0].corte),
      REPOSICION: Number(countRows[0].reposicion),
      FALLIDAS: Number(countRows[0].fallidas)
    };

    let total = conteos.ALL;
    if (vista) {
      const whereClause = sql.slice(sql.indexOf("WHERE 1=1"));
      const countSql = `
        SELECT COUNT(*) AS total
        FROM trabajos t
        LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
        LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
        ${whereClause}
      `;
      const [totalRows] = await pool.query(countSql, params);
      total = Number(totalRows[0].total || 0);
    }

    sql += " ORDER BY fecha DESC, t.hora DESC LIMIT ? OFFSET ?";

    const [rows] = await pool.query(sql, [...params, limit, offset]);

    const data = rol === "TRABAJADOR"
      ? rows.map((row) => ({
          ...row,
          es_mi_ruta:
            row.trabajador_id === trabajador_id ||
            (row.trabajador_id === null && cuadrilla_id != null && row.cuadrilla_id === cuadrilla_id)
        }))
      : rows;

    return res.json({
      success: true,
      total,
      conteos,
      limit,
      offset,
      data
    });
  } catch (error) {
    console.error("Error al consultar trabajos:", error.code || error.name);

    res.status(500).json({
      success: false,
      message: "Error al consultar los trabajos"
    });
  }
};

const obtenerTrabajadoresTrabajos = async (req, res) => {
  try {
    const { tipo, resultado, fecha_desde, fecha_hasta } = req.query;

    let sql = `
      SELECT 
        t.id,
        t.cuenta_contrato,
        t.aviso,
        t.direccion,
        t.localidad,
        t.medidor,
        ${FECHA_TRABAJO} AS fecha,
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

    const visibilidad = construirFiltroVisibilidadTrabajos(req.usuario);
    if (visibilidad.error) {
      return res.status(visibilidad.error.status).json({
        success: false,
        message: visibilidad.error.message
      });
    }
    sql += visibilidad.sql;
    params.push(...visibilidad.params);

    if (tipo) {
      sql += " AND t.tipo = ?";
      params.push(tipo.toUpperCase());
    }
    if (resultado) {
      sql += " AND t.resultado = ?";
      params.push(resultado.toUpperCase());
    }
    if (fecha_desde) {
      sql += ` AND ${FECHA_TRABAJO} >= ?`;
      params.push(fecha_desde);
    }
    if (fecha_hasta) {
      sql += ` AND ${FECHA_TRABAJO} <= ?`;
      params.push(fecha_hasta);
    }

    sql += ` ORDER BY fecha DESC, t.hora DESC LIMIT 200`;

    const [rows] = await pool.query(sql, params);

    return res.json({ success: true, total: rows.length, data: rows });
  } catch (error) {
    console.error("Error al consultar trabajos:", error.code || error.name);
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
    res.status(500).json({ success: false, message: "Error al calcular ganancias" });
  }
};

/**
 * Exporta novedades y cierres de trabajos en formato .xlsx (GET /api/trabajos/exportar).
 */
const exportarTrabajosXlsx = async (req, res) => {
  try {
    const fechaDesde = req.query.fecha_desde ? String(req.query.fecha_desde).trim() : null;
    const fechaHasta = req.query.fecha_hasta ? String(req.query.fecha_hasta).trim() : null;
    const tipo = req.query.tipo ? String(req.query.tipo).trim().toUpperCase() : null;

    if (tipo && !TIPOS_TRABAJO_VALIDOS.has(tipo)) {
      return res.status(400).json({ success: false, message: "Tipo de trabajo no válido" });
    }

    let sql = `
      SELECT
        t.id,
        t.aviso,
        t.cuenta_contrato,
        t.tipo,
        ${FECHA_TRABAJO} AS fecha,
        t.medidor,
        lo.medidor_detectado,
        lo.indice_consumo,
        t.resultado,
        t.accion,
        t.origen_cierre,
        t.numero_sello,
        c.nombre AS cuadrilla_nombre,
        tr.nombre AS trabajador_nombre,
        t.cerrado_en,
        lo.gps_lat,
        lo.gps_lng,
        lo.foto_url
      FROM trabajos t
      LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
      LEFT JOIN trabajadores tr ON tr.id = t.trabajador_id
      LEFT JOIN lecturas_ocr lo ON lo.id = (
        SELECT lo2.id
        FROM lecturas_ocr lo2
        WHERE lo2.trabajo_id = t.id
        ORDER BY lo2.id DESC
        LIMIT 1
      )
      WHERE 1=1
    `;
    const params = [];

    if (fechaDesde) {
      sql += ` AND ${FECHA_TRABAJO} >= ?`;
      params.push(fechaDesde);
    }
    if (fechaHasta) {
      sql += ` AND ${FECHA_TRABAJO} <= ?`;
      params.push(fechaHasta);
    }
    if (tipo) {
      sql += " AND t.tipo = ?";
      params.push(tipo);
    }

    sql += " ORDER BY fecha DESC, t.id DESC";

    const [rows] = await pool.query(sql, params);

    const filasExcel = rows.map((row) => ({
      "Aviso": row.aviso || "",
      "Cuenta Contrato": row.cuenta_contrato || "",
      "Tipo de Trabajo": row.tipo || "",
      "Fecha": row.fecha || "",
      "Medidor": row.medidor || "",
      "Medidor Terreno": row.medidor_detectado || "",
      "Índice de Consumo": row.indice_consumo || "",
      "Resultado": row.resultado || "",
      "Acción": row.accion || "",
      "Origen Cierre": row.origen_cierre || "",
      "Número de Sello": row.numero_sello || "",
      "Cuadrilla": row.cuadrilla_nombre || "",
      "Trabajador": row.trabajador_nombre || "",
      "Cerrado En": row.cerrado_en || "",
      "GPS Lat": row.gps_lat ?? "",
      "GPS Lng": row.gps_lng ?? "",
      "Foto Evidencia": row.foto_url || ""
    }));

    const workbook = XLSX.utils.book_new();
    const worksheet = XLSX.utils.json_to_sheet(filasExcel);
    XLSX.utils.book_append_sheet(workbook, worksheet, "Novedades");

    const buffer = XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="novedades-trabajos.xlsx"'
    );
    return res.status(200).send(buffer);
  } catch (error) {
    console.error("Error al exportar trabajos:", error.code || error.name);
    return res.status(500).json({
      success: false,
      message: "Error al exportar novedades"
    });
  }
};

async function exportarResumen(req, res) {
  const { tipo, fecha_desde, fecha_hasta } = req.query;
  const fechaValida = valor => valor === undefined || (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor));
  if (!fechaValida(fecha_desde) || !fechaValida(fecha_hasta) || (tipo !== undefined && !TIPOS_TRABAJO_VALIDOS.has(tipo))) {
    return res.status(400).json({ success: false, message: "Filtros de resumen no válidos" });
  }
  const filtros = ["t.cerrado_en IS NOT NULL"];
  const params = [];
  if (fecha_desde) { filtros.push("t.cerrado_en >= ?"); params.push(fecha_desde); }
  if (fecha_hasta) { filtros.push("t.cerrado_en < DATE_ADD(?, INTERVAL 1 DAY)"); params.push(fecha_hasta); }
  if (tipo) { filtros.push("t.tipo = ?"); params.push(tipo); }

  try {
    const [rows] = await pool.query(`
      SELECT DATE_FORMAT(t.cerrado_en, '%Y-%m-%d') AS fecha_cierre, t.tipo, t.resultado,
             COALESCE(c.nombre, 'Sin cuadrilla') AS cuadrilla, COUNT(*) AS total
      FROM trabajos t LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
      WHERE ${filtros.join(" AND ")}
      GROUP BY fecha_cierre, t.tipo, t.resultado, cuadrilla ORDER BY fecha_cierre DESC, t.tipo, cuadrilla
    `, params);
    const libro = XLSX.utils.book_new();
    const hoja = XLSX.utils.json_to_sheet(rows.map(r => ({
      "Fecha de Cierre": r.fecha_cierre, "Tipo de Trabajo": r.tipo,
      Resultado: r.resultado, Cuadrilla: r.cuadrilla, Trabajos: Number(r.total)
    })), { header: ["Fecha de Cierre", "Tipo de Trabajo", "Resultado", "Cuadrilla", "Trabajos"] });
    XLSX.utils.book_append_sheet(libro, hoja, "Resumen de Cierres");
    res.attachment("resumen-cierres.xlsx");
    return res.send(XLSX.write(libro, { type: "buffer", bookType: "xlsx" }));
  } catch (error) {
    console.error("Error al exportar el resumen de Cierres", error.code);
    return res.status(500).json({ success: false, message: "Error al exportar el resumen" });
  }
}

module.exports = {
  exportarResumen,
  obtenerTrabajos,
  obtenerTrabajadoresTrabajos,
  calcularGanancias,
  exportarTrabajosXlsx
};
