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
                c.nombre AS nombre_cuadrilla,
                c.lider_id AS cuadrilla_lider_id,
                tr_lider.nombre AS cuadrilla_lider_nombre
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr ON t.trabajador_id = tr.id
            LEFT JOIN trabajadores tr_lider ON c.lider_id = tr_lider.id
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

    /**
     * Asigna una cuadrilla a un trabajo individual registrando auditoría en historial_cambios.
     */
    async asignarCuadrilla(trabajoId, cuadrillaId, usuarioId = null) {
        const id = Number(trabajoId);
        const cId = cuadrillaId ? Number(cuadrillaId) : null;

        if (cId !== null) {
            const [cuadRows] = await this.pool.query("SELECT id FROM cuadrillas WHERE id = ? AND activa = 1", [cId]);
            if (cuadRows.length === 0) {
                const err = new Error(`Cuadrilla con ID ${cId} no encontrada o no está activa`);
                err.status = 404;
                throw err;
            }
        }

        const [rows] = await this.pool.query("SELECT id, cuadrilla_id FROM trabajos WHERE id = ?", [id]);
        if (rows.length === 0) {
            const err = new Error(`Trabajo con ID ${id} no encontrado`);
            err.status = 404;
            throw err;
        }

        const previoId = rows[0].cuadrilla_id;
        if (previoId !== cId) {
            await this.pool.query("UPDATE trabajos SET cuadrilla_id = ? WHERE id = ?", [cId, id]);
            await this.pool.query(
                "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                [id, "cuadrilla_id", previoId !== null ? String(previoId) : "SIN_ASIGNAR", cId !== null ? String(cId) : "SIN_ASIGNAR", usuarioId]
            );
        }

        // Devolver el trabajo con los datos actualizados de cuadrilla y líder
        const [updatedRows] = await this.pool.query(`
            SELECT
                t.id, t.cuenta_contrato, t.aviso, t.direccion, t.localidad, t.medidor,
                t.fecha, t.hora, t.tipo, t.accion, t.estado_plataforma, t.estado_respuesta,
                t.resultado, t.trabajador_id,
                c.id AS cuadrilla_id, c.nombre AS cuadrilla_nombre,
                c.lider_id AS cuadrilla_lider_id,
                tr_lider.nombre AS cuadrilla_lider_nombre
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr_lider ON c.lider_id = tr_lider.id
            WHERE t.id = ?
        `, [id]);

        return updatedRows[0];
    }

    /**
     * Asigna una cuadrilla a un lote de trabajos de forma masiva registrando auditoría.
     */
    async asignarCuadrillaMasivo(trabajoIds, cuadrillaId, usuarioId = null) {
        if (!Array.isArray(trabajoIds) || trabajoIds.length === 0) {
            const err = new Error("Se requiere una lista de IDs de trabajos válida");
            err.status = 400;
            throw err;
        }

        const validIds = trabajoIds.map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
        if (validIds.length === 0) {
            const err = new Error("No hay IDs de trabajos válidos para asignar");
            err.status = 400;
            throw err;
        }

        const cId = cuadrillaId ? Number(cuadrillaId) : null;

        if (cId !== null) {
            const [cuadRows] = await this.pool.query("SELECT id FROM cuadrillas WHERE id = ? AND activa = 1", [cId]);
            if (cuadRows.length === 0) {
                const err = new Error(`Cuadrilla con ID ${cId} no encontrada o no está activa`);
                err.status = 404;
                throw err;
            }
        }

        // Consultar valores previos para historial
        const placeholders = validIds.map(() => "?").join(",");
        const [prevRows] = await this.pool.query(
            `SELECT id, cuadrilla_id FROM trabajos WHERE id IN (${placeholders})`,
            validIds
        );

        // Actualizar trabajos
        await this.pool.query(
            `UPDATE trabajos SET cuadrilla_id = ? WHERE id IN (${placeholders})`,
            [cId, ...validIds]
        );

        // Registrar cambios en historial
        const historialInserts = prevRows
            .filter(r => r.cuadrilla_id !== cId)
            .map(r => [
                r.id,
                "cuadrilla_id",
                r.cuadrilla_id !== null ? String(r.cuadrilla_id) : "SIN_ASIGNAR",
                cId !== null ? String(cId) : "SIN_ASIGNAR",
                usuarioId
            ]);

        if (historialInserts.length > 0) {
            await this.pool.query(
                "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES ?",
                [historialInserts]
            );
        }

        return {
            total_actualizados: validIds.length,
            cuadrilla_id: cId
        };
    }

    /**
     * Obtiene el listado de cuadrillas activas junto con su carga actual de trabajo
     * (trabajos pendientes y total asignados) y datos de su líder.
     */
    async obtenerCargaCuadrillas() {
        const [rows] = await this.pool.query(`
            SELECT
                c.id,
                c.nombre,
                c.activa,
                c.lider_id,
                tr_lider.nombre AS lider_nombre,
                COUNT(DISTINCT tr.id) AS total_trabajadores,
                COUNT(DISTINCT CASE WHEN t.resultado IN ('PENDIENTE', 'POR_REVISAR') THEN t.id END) AS trabajos_pendientes,
                COUNT(DISTINCT t.id) AS total_trabajos_asignados
            FROM cuadrillas c
            LEFT JOIN trabajadores tr_lider ON c.lider_id = tr_lider.id
            LEFT JOIN trabajadores tr ON tr.cuadrilla_id = c.id AND tr.activo = TRUE
            LEFT JOIN trabajos t ON t.cuadrilla_id = c.id
            WHERE c.activa = TRUE
            GROUP BY c.id, c.nombre, c.activa, c.lider_id, tr_lider.nombre
            ORDER BY c.nombre ASC
        `);
        return rows;
    }

    /**
     * Retorna los trabajos asignados para la cuadrilla del trabajador en la fecha indicada (ADR 0002).
     */
    async obtenerMisAsignaciones({ trabajador_id, cuadrilla_id = null, fecha = null }) {
        let finalCuadrillaId = cuadrilla_id;

        if (!finalCuadrillaId && trabajador_id) {
            const [tRows] = await this.pool.query(
                "SELECT cuadrilla_id FROM trabajadores WHERE id = ? AND activo = 1",
                [trabajador_id]
            );
            if (tRows.length > 0) {
                finalCuadrillaId = tRows[0].cuadrilla_id;
            }
        }

        if (!finalCuadrillaId) {
            return {
                total: 0,
                cuadrilla: null,
                data: []
            };
        }

        const [cRows] = await this.pool.query(
            "SELECT id, nombre, codigo FROM cuadrillas WHERE id = ?",
            [finalCuadrillaId]
        );
        const cuadrillaInfo = cRows[0] || { id: finalCuadrillaId, nombre: `Cuadrilla #${finalCuadrillaId}` };

        let query = `
            SELECT
                t.id,
                t.aviso,
                t.cuenta_contrato,
                t.tipo,
                t.accion,
                t.direccion,
                t.localidad,
                t.medidor,
                t.coordenada_x,
                t.coordenada_y,
                t.estado_plataforma,
                t.estado_respuesta,
                t.resultado,
                t.fecha,
                t.hora,
                t.motivo_fallo_id,
                mf.codigo AS motivo_fallo_codigo,
                t.observacion_fallo,
                t.lectura_medidor,
                t.numero_sello,
                t.evidencia_fotografica
            FROM trabajos t
            LEFT JOIN motivos_fallo mf ON t.motivo_fallo_id = mf.id
            WHERE t.cuadrilla_id = ?
        `;
        const params = [finalCuadrillaId];

        if (fecha) {
            query += " AND (t.fecha = ? OR t.fecha LIKE CONCAT(?, '%'))";
            params.push(fecha, fecha);
        } else {
            query += " AND (t.fecha = CURDATE() OR t.fecha = DATE_FORMAT(NOW(), '%Y-%m-%d') OR t.fecha = DATE_FORMAT(NOW(), '%d/%m/%Y'))";
        }

        query += " ORDER BY t.id ASC";

        const [rows] = await this.pool.query(query, params);

        return {
            total: rows.length,
            cuadrilla: cuadrillaInfo,
            data: rows
        };
    }

    /**
     * Sincronización en lote de resoluciones de trabajos desde aplicativo móvil (ADR 0002 / ADR 0003).
     */
    async sincronizarBatch({ resultados, usuario_id = null }) {
        if (!Array.isArray(resultados) || resultados.length === 0) {
            return {
                success: true,
                procesados: [],
                errores: []
            };
        }

        // Validar si el usuario_id existe para integridad referencial
        let validUserId = null;
        if (usuario_id) {
            const [uRows] = await this.pool.query("SELECT id FROM usuarios WHERE id = ?", [usuario_id]);
            if (uRows.length > 0) validUserId = usuario_id;
        }

        // Cache de motivos de fallo
        const [motivos] = await this.pool.query("SELECT id, codigo, descripcion FROM motivos_fallo");
        const motivosPorCodigo = new Map();
        for (const m of motivos) {
            motivosPorCodigo.set(m.codigo.toUpperCase(), m);
            motivosPorCodigo.set(m.descripcion.toUpperCase(), m);
        }

        const procesados = [];
        const errores = [];

        for (const item of resultados) {
            const trabajoId = Number(item.trabajo_id);
            if (!trabajoId) {
                errores.push({ trabajo_id: item.trabajo_id, error: "ID de trabajo no proporcionado o inválido" });
                continue;
            }

            const [tRows] = await this.pool.query(
                "SELECT * FROM trabajos WHERE id = ?",
                [trabajoId]
            );

            if (tRows.length === 0) {
                errores.push({ trabajo_id: trabajoId, error: "Trabajo no encontrado" });
                continue;
            }

            const actual = tRows[0];
            const resultado = (item.resultado || "").toUpperCase();

            if (resultado === "COMPLETADO") {
                const coordY = item.latitud != null ? String(item.latitud) : actual.coordenada_y;
                const coordX = item.longitud != null ? String(item.longitud) : actual.coordenada_x;
                const medidor = item.lectura_medidor || actual.lectura_medidor;
                const sello = item.numero_sello || actual.numero_sello;

                await this.pool.query(`
                    UPDATE trabajos SET
                        resultado = 'COMPLETADO',
                        accion = 'COMPLETADO',
                        estado_plataforma = 'Ejecutado',
                        estado_respuesta = 'Completado',
                        lectura_medidor = ?,
                        numero_sello = ?,
                        motivo_fallo_id = NULL,
                        observacion_fallo = NULL,
                        coordenada_y = ?,
                        coordenada_x = ?
                    WHERE id = ?
                `, [medidor, sello, coordY, coordX, trabajoId]);

                // Registrar cambios en historial si varían
                if (actual.resultado !== "COMPLETADO") {
                    await this.pool.query(
                        "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                        [trabajoId, "resultado", actual.resultado, "COMPLETADO", validUserId]
                    );
                }
                if (item.lectura_medidor && item.lectura_medidor !== actual.lectura_medidor) {
                    await this.pool.query(
                        "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                        [trabajoId, "lectura_medidor", actual.lectura_medidor, item.lectura_medidor, validUserId]
                    );
                }
                if (item.numero_sello && item.numero_sello !== actual.numero_sello) {
                    await this.pool.query(
                        "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                        [trabajoId, "numero_sello", actual.numero_sello, item.numero_sello, validUserId]
                    );
                }

                // Auditoría de operación
                await this.pool.query(
                    "INSERT INTO auditoria_operaciones (usuario_id, accion, entidad, entidad_id, detalles) VALUES (?, ?, ?, ?, ?)",
                    [validUserId, "SYNC_MOVIL_COMPLETADO", "TRABAJO", String(trabajoId), JSON.stringify(item)]
                );

                procesados.push(trabajoId);
            } else if (resultado === "FALLIDO") {
                const motivoCodigo = (item.motivo_fallo || "").toUpperCase();
                const motivoObj = motivosPorCodigo.get(motivoCodigo);
                const motivoId = motivoObj ? motivoObj.id : null;
                const motivoDesc = motivoObj ? motivoObj.descripcion : (item.motivo_fallo || "Visita Fallida");
                const obs = item.observacion_fallo || motivoDesc;

                const coordY = item.latitud != null ? String(item.latitud) : actual.coordenada_y;
                const coordX = item.longitud != null ? String(item.longitud) : actual.coordenada_x;

                await this.pool.query(`
                    UPDATE trabajos SET
                        resultado = 'FALLIDO',
                        motivo_fallo_id = ?,
                        accion = ?,
                        observacion_fallo = ?,
                        estado_plataforma = 'Ejecutado',
                        estado_respuesta = 'Fallido',
                        coordenada_y = ?,
                        coordenada_x = ?
                    WHERE id = ?
                `, [motivoId, motivoDesc, obs, coordY, coordX, trabajoId]);

                if (actual.resultado !== "FALLIDO") {
                    await this.pool.query(
                        "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                        [trabajoId, "resultado", actual.resultado, "FALLIDO", validUserId]
                    );
                }
                if (motivoDesc !== actual.accion) {
                    await this.pool.query(
                        "INSERT INTO historial_cambios (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id) VALUES (?, ?, ?, ?, ?)",
                        [trabajoId, "accion", actual.accion, motivoDesc, validUserId]
                    );
                }

                await this.pool.query(
                    "INSERT INTO auditoria_operaciones (usuario_id, accion, entidad, entidad_id, detalles) VALUES (?, ?, ?, ?, ?)",
                    [validUserId, "SYNC_MOVIL_FALLIDO", "TRABAJO", String(trabajoId), JSON.stringify(item)]
                );

                procesados.push(trabajoId);
            } else {
                errores.push({ trabajo_id: trabajoId, error: `Resultado '${resultado}' no reconocido` });
            }
        }

        return {
            success: true,
            procesados,
            errores
        };
    }

    /**
     * Registra una evidencia fotográfica en la BD y actualiza el flag de evidencia en trabajos (ADR 0002).
     */
    async registrarEvidencia({ trabajoId, tipoEvidencia = "OTRO", archivo, latitud = null, longitud = null, timestamp = null, usuarioId = null }) {
        const id = Number(trabajoId);
        const [tRows] = await this.pool.query("SELECT id FROM trabajos WHERE id = ?", [id]);
        if (tRows.length === 0) {
            const err = new Error(`Trabajo con ID ${id} no encontrado`);
            err.status = 404;
            throw err;
        }

        let validUserId = null;
        if (usuarioId) {
            const [uRows] = await this.pool.query("SELECT id FROM usuarios WHERE id = ?", [usuarioId]);
            if (uRows.length > 0) validUserId = usuarioId;
        }

        const tipoValido = ["MEDIDOR", "SELLO", "FACHADA", "IMPEDIMENTO", "OTRO"].includes(tipoEvidencia.toUpperCase())
            ? tipoEvidencia.toUpperCase()
            : "OTRO";

        const [res] = await this.pool.query(`
            INSERT INTO evidencias (
                trabajo_id, tipo_evidencia, nombre_archivo, ruta_archivo,
                mimetype, tamanio_bytes, latitud, longitud, timestamp_captura
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            id,
            tipoValido,
            archivo.originalname || archivo.filename,
            archivo.path || archivo.filename,
            archivo.mimetype || "image/jpeg",
            archivo.size || 0,
            latitud,
            longitud,
            timestamp
        ]);

        await this.pool.query("UPDATE trabajos SET evidencia_fotografica = 1 WHERE id = ?", [id]);

        await this.pool.query(
            "INSERT INTO auditoria_operaciones (usuario_id, accion, entidad, entidad_id, detalles) VALUES (?, ?, ?, ?, ?)",
            [validUserId, "SUBIR_EVIDENCIA", "TRABAJO", String(id), JSON.stringify({ evidencia_id: res.insertId, tipo: tipoValido })]
        );

        return {
            evidencia_id: res.insertId
        };
    }

    /**
     * Obtiene los trabajos para la generación de la planilla Excel de cierre diario.
     * Incluye datos de cuadrilla, jefe de cuadrilla y motivos de fallo normalizados.
     *
     * @param {Object} params - { fecha, tipo, alcance, cuadrilla_id }
     * @returns {Promise<Array>} Lista de trabajos con relaciones
     */
    async obtenerParaCierreDiario({ fecha, tipo, alcance, cuadrilla_id } = {}) {
        const conditions = [];
        const params = [];

        if (fecha) {
            conditions.push("(t.fecha = ? OR t.fecha LIKE ?)");
            params.push(fecha, `${fecha}%`);
        }

        if (tipo && tipo !== "TODOS") {
            conditions.push("t.tipo = ?");
            params.push(tipo);
        }

        if (cuadrilla_id) {
            conditions.push("t.cuadrilla_id = ?");
            params.push(cuadrilla_id);
        }

        if (alcance === "EJECUTADOS") {
            conditions.push("t.resultado IN ('COMPLETADO', 'FALLIDO')");
        } else if (alcance === "COMPLETADO") {
            conditions.push("t.resultado = 'COMPLETADO'");
        } else if (alcance === "FALLIDO") {
            conditions.push("t.resultado = 'FALLIDO'");
        }

        const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

        const [rows] = await this.pool.query(`
            SELECT
                t.id,
                t.cuenta_contrato,
                t.aviso,
                t.fecha,
                t.hora,
                t.tipo,
                t.accion,
                t.resultado,
                t.direccion,
                t.localidad,
                t.medidor,
                t.coordenada_x,
                t.coordenada_y,
                t.observacion_fallo,
                t.lectura_medidor,
                t.numero_sello,
                t.evidencia_fotografica,
                c.id AS cuadrilla_id,
                c.nombre AS cuadrilla_nombre,
                c.codigo AS cuadrilla_codigo,
                tr_lider.nombre AS cuadrilla_lider_nombre,
                mf.codigo AS motivo_codigo,
                mf.descripcion AS motivo_descripcion
            FROM trabajos t
            LEFT JOIN cuadrillas c ON t.cuadrilla_id = c.id
            LEFT JOIN trabajadores tr_lider ON c.lider_id = tr_lider.id
            LEFT JOIN motivos_fallo mf ON t.motivo_fallo_id = mf.id
            ${whereSql}
            ORDER BY c.nombre ASC, t.resultado ASC, t.aviso ASC
        `, params);

        return rows;
    }
}

module.exports = new TrabajoRepository();
module.exports.TrabajoRepository = TrabajoRepository;
