const pool = require("../config/database");

class TrabajoRepository {
    constructor(dbPool = pool) {
        this.pool = dbPool;
    }

    /**
     * Consulta trabajos de forma paginada y optimizada.
     * Soporta filtros de interfaz web (vista) y de aplicación móvil (tipo, estado).
     *
     * @param {Object} options
     * @param {Object} options.usuario - { rol, trabajador_id }
     * @param {Object} options.filtros - { vista, tipo, estado, resultado, fecha_desde, fecha_hasta, cuadrilla }
     * @param {Object} options.paginacion - { limit, offset }
     * @returns {Promise<Object>} { total, conteos, limit, offset, data }
     */
    async listarPaginado({ usuario, filtros = {}, paginacion = {} }) {
        const { rol, trabajador_id } = usuario || {};
        const {
            vista,
            tipo,
            estado,
            resultado,
            fecha_desde,
            fecha_hasta,
            cuadrilla,
            busqueda
        } = filtros;

        const limit = paginacion.limit === undefined ? 50 : Number(paginacion.limit);
        const offset = paginacion.offset === undefined ? 0 : Number(paginacion.offset);

        if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000 || !Number.isSafeInteger(offset) || offset < 0) {
            const err = new Error("Los parámetros de paginación no son válidos (limit entre 1 y 1000, offset >= 0)");
            err.status = 400;
            throw err;
        }

        // Construcción de condiciones WHERE compartidas
        const baseConditions = [];
        const baseParams = [];

        // 1. Autorización por rol
        if (rol === "TRABAJADOR") {
            if (!trabajador_id) {
                const err = new Error("La cuenta no tiene un trabajador asociado");
                err.status = 403;
                throw err;
            }
            baseConditions.push("t.trabajador_id = ?");
            baseParams.push(trabajador_id);
        } else if (rol === "ADMIN" || rol === "OFICINA" || rol === "CONTADOR") {
            // ADMIN, OFICINA y CONTADOR consultan todos los trabajos
            if (cuadrilla) {
                baseConditions.push("(tr.nombre LIKE ? OR c.id = ? OR c.codigo = ?)");
                baseParams.push(`%${cuadrilla}%`, cuadrilla, cuadrilla);
            }
        } else {
            const err = new Error("Rol sin permisos de consulta");
            err.status = 403;
            throw err;
        }

        // 2. Filtro de fechas
        if (fecha_desde) {
            baseConditions.push("t.fecha >= ?");
            baseParams.push(fecha_desde);
        }
        if (fecha_hasta) {
            baseConditions.push("t.fecha <= ?");
            baseParams.push(fecha_hasta);
        }

        const baseWhereSql = baseConditions.length > 0
            ? "WHERE " + baseConditions.join(" AND ")
            : "";

        // 3. Filtros específicos (vista web o tipo/resultado móvil)
        const specificConditions = [...baseConditions];
        const specificParams = [...baseParams];

        if (vista) {
            switch (vista.toUpperCase()) {
                case "CORTE":
                    specificConditions.push("t.tipo = 'CORTE' AND t.resultado = 'COMPLETADO'");
                    break;
                case "REPOSICION":
                    specificConditions.push("t.tipo = 'REPOSICION' AND t.resultado = 'COMPLETADO'");
                    break;
                case "FALLIDAS":
                    specificConditions.push("t.resultado = 'FALLIDO'");
                    break;
                case "PENDIENTES":
                    specificConditions.push("t.resultado IN ('PENDIENTE', 'POR_REVISAR')");
                    break;
                default: {
                    const err = new Error(`Vista no válida: '${vista}'`);
                    err.status = 400;
                    throw err;
                }
            }
        }

        if (tipo) {
            specificConditions.push("t.tipo = ?");
            specificParams.push(tipo.toUpperCase());
        }

        const estadoFiltro = resultado || estado;
        if (estadoFiltro) {
            const estadoNorm = estadoFiltro.toUpperCase();
            if (estadoNorm === "PENDIENTES" || estadoNorm === "PENDIENTE") {
                specificConditions.push("t.resultado IN ('PENDIENTE', 'POR_REVISAR')");
            } else {
                specificConditions.push("t.resultado = ?");
                specificParams.push(estadoNorm);
            }
        }

        if (busqueda && busqueda.trim()) {
            const term = `%${busqueda.trim()}%`;
            specificConditions.push("(t.aviso LIKE ? OR t.cuenta_contrato LIKE ? OR t.direccion LIKE ? OR c.nombre LIKE ?)");
            specificParams.push(term, term, term, term);
        }

        const specificWhereSql = specificConditions.length > 0
            ? "WHERE " + specificConditions.join(" AND ")
            : "";

        // 4. Queries optimizadas
        const metricsQuery = `
            SELECT
                COALESCE(SUM(CASE WHEN t.resultado IN ('PENDIENTE', 'POR_REVISAR') THEN 1 ELSE 0 END), 0) AS pendientes,
                COALESCE(SUM(CASE WHEN t.tipo = 'CORTE' AND t.resultado = 'COMPLETADO' THEN 1 ELSE 0 END), 0) AS corte,
                COALESCE(SUM(CASE WHEN t.tipo = 'REPOSICION' AND t.resultado = 'COMPLETADO' THEN 1 ELSE 0 END), 0) AS reposicion,
                COALESCE(SUM(CASE WHEN t.resultado = 'FALLIDO' THEN 1 ELSE 0 END), 0) AS fallidas
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
            ${baseWhereSql}
        `;

        const totalQuery = `
            SELECT COUNT(*) AS total
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
            ${specificWhereSql}
        `;

        const dataQuery = `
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
                t.estado_respuesta,
                t.resultado,
                t.trabajador_id,
                t.coordenada_x,
                t.coordenada_y,
                c.id AS cuadrilla_id,
                c.nombre AS cuadrilla_nombre,
                c.nombre AS nombre_cuadrilla
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
            ${specificWhereSql}
            ORDER BY t.fecha DESC, t.hora DESC
            LIMIT ? OFFSET ?
        `;

        const [
            [metricRows],
            [totalRows],
            [dataRows]
        ] = await Promise.all([
            this.pool.query(metricsQuery, baseParams),
            this.pool.query(totalQuery, specificParams),
            this.pool.query(dataQuery, [...specificParams, limit, offset])
        ]);

        const conteos = {
            PENDIENTES: Number(metricRows[0]?.pendientes || 0),
            CORTE: Number(metricRows[0]?.corte || 0),
            REPOSICION: Number(metricRows[0]?.reposicion || 0),
            FALLIDAS: Number(metricRows[0]?.fallidas || 0)
        };

        const total = Number(totalRows[0]?.total || 0);

        return {
            total,
            conteos,
            limit,
            offset,
            data: dataRows
        };
    }
}

module.exports = new TrabajoRepository();
module.exports.TrabajoRepository = TrabajoRepository;
