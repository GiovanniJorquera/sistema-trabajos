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

    async listarMotivosFallo(ambito) {
        const conditions = ["activo = TRUE"];
        const params = [];

        if (ambito) {
            conditions.push("(aplica_a = ? OR aplica_a = 'AMBOS')");
            params.push(ambito);
        }

        const [rows] = await this.pool.query(`
            SELECT id, codigo, descripcion, aplica_a, requiere_foto, activo
            FROM motivos_fallo
            WHERE ${conditions.join(" AND ")}
            ORDER BY descripcion ASC
        `, params);
        return rows;
    }

    async listarMisAsignaciones({ trabajadorId, cuadrillaId, incluirEjecutados = false }) {
        const assignments = [];
        const params = [];

        if (trabajadorId) {
            assignments.push("t.trabajador_id = ?");
            params.push(trabajadorId);
        }
        if (cuadrillaId) {
            assignments.push("t.cuadrilla_id = ?");
            params.push(cuadrillaId);
        }
        if (assignments.length === 0) {
            return [];
        }

        const conditions = [`(${assignments.join(" OR ")})`];
        if (!incluirEjecutados) {
            conditions.push("t.resultado IN ('PENDIENTE', 'POR_REVISAR')");
        }

        const [rows] = await this.pool.query(`
            SELECT
                t.id,
                t.trabajador_id,
                t.cuadrilla_id,
                t.cuenta_contrato,
                t.aviso,
                t.tipo,
                t.fecha,
                t.hora,
                t.direccion,
                t.localidad,
                t.medidor,
                t.coordenada_x,
                t.coordenada_y,
                t.accion,
                t.estado_plataforma,
                t.estado_respuesta,
                t.resultado,
                t.motivo_fallo_id,
                t.observacion_fallo,
                t.lectura_medidor,
                t.numero_sello,
                t.evidencia_fotografica,
                c.nombre AS cuadrilla_nombre,
                c.lider_id AS cuadrilla_lider_id,
                tr_lider.nombre AS cuadrilla_lider_nombre
            FROM trabajos t
            LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
            LEFT JOIN trabajadores tr_lider ON tr_lider.id = c.lider_id
            WHERE ${conditions.join(" AND ")}
            ORDER BY t.fecha ASC, t.hora ASC, t.id ASC
        `, params);
        return rows;
    }

    async sincronizarBatch({ usuario, resultados, ipOrigen = null }) {
        const connection = await this.pool.getConnection();
        let transactionStarted = false;

        try {
            await connection.beginTransaction();
            transactionStarted = true;

            const ids = resultados.map(item => item.trabajo_id);
            const placeholders = ids.map(() => "?").join(",");
            const [trabajos] = await connection.query(`
                SELECT
                    id, tipo, trabajador_id, cuadrilla_id, resultado, accion,
                    motivo_fallo_id, observacion_fallo, lectura_medidor,
                    numero_sello, coordenada_x, coordenada_y, fecha, hora,
                    evidencia_fotografica
                FROM trabajos
                WHERE id IN (${placeholders})
                FOR UPDATE
            `, ids);
            const trabajosPorId = new Map(trabajos.map(trabajo => [Number(trabajo.id), trabajo]));

            for (const id of ids) {
                if (!trabajosPorId.has(id)) {
                    const error = new Error(`Trabajo con ID ${id} no encontrado`);
                    error.status = 404;
                    throw error;
                }
            }

            const puedeGestionarTodos = ["ADMIN", "OFICINA"].includes(usuario.rol);
            for (const trabajo of trabajos) {
                const asignadoAlTrabajador = usuario.trabajador_id &&
                    Number(trabajo.trabajador_id) === usuario.trabajador_id;
                const asignadoALaCuadrilla = usuario.cuadrilla_id &&
                    Number(trabajo.cuadrilla_id) === usuario.cuadrilla_id;
                if (!puedeGestionarTodos && !asignadoAlTrabajador && !asignadoALaCuadrilla) {
                    const error = new Error(`El usuario no tiene asignado el trabajo ${trabajo.id}`);
                    error.status = 403;
                    throw error;
                }
            }

            const motivoIds = [...new Set(
                resultados
                    .filter(item => item.resultado === "FALLIDO")
                    .map(item => item.motivo_fallo_id)
            )];
            const motivosPorId = new Map();
            if (motivoIds.length > 0) {
                const [motivos] = await connection.query(`
                    SELECT id, descripcion, aplica_a, activo
                    FROM motivos_fallo
                    WHERE id IN (?) AND activo = TRUE
                `, [motivoIds]);
                for (const motivo of motivos) {
                    motivosPorId.set(Number(motivo.id), motivo);
                }
            }

            const historial = [];
            const auditorias = [];
            for (const item of resultados) {
                const trabajo = trabajosPorId.get(item.trabajo_id);
                const cambios = {
                    resultado: item.resultado
                };

                if (item.resultado === "FALLIDO") {
                    if (!["CORTE", "REPOSICION"].includes(trabajo.tipo)) {
                        const error = new Error(`No se puede registrar un motivo de fallo para trabajos de tipo ${trabajo.tipo}`);
                        error.status = 400;
                        throw error;
                    }
                    const motivo = motivosPorId.get(item.motivo_fallo_id);
                    if (!motivo) {
                        const error = new Error(`El motivo de fallo ${item.motivo_fallo_id} no existe o está inactivo`);
                        error.status = 400;
                        throw error;
                    }
                    if (motivo.aplica_a !== "AMBOS" && motivo.aplica_a !== trabajo.tipo) {
                        const error = new Error(`El motivo ${item.motivo_fallo_id} no aplica a trabajos de tipo ${trabajo.tipo}`);
                        error.status = 400;
                        throw error;
                    }
                    cambios.motivo_fallo_id = item.motivo_fallo_id;
                    cambios.observacion_fallo = item.observacion_fallo ?? null;
                    cambios.accion = motivo.descripcion;
                } else {
                    cambios.motivo_fallo_id = null;
                    cambios.observacion_fallo = null;
                }

                const optionalFields = [
                    ["lectura_medidor", "lectura_medidor"],
                    ["numero_sello", "numero_sello"],
                    ["coordenada_x", "coordenada_x"],
                    ["coordenada_y", "coordenada_y"],
                    ["fecha_ejecucion", "fecha"],
                    ["hora_ejecucion", "hora"],
                    ["evidencia_fotografica", "evidencia_fotografica"]
                ];
                for (const [inputField, column] of optionalFields) {
                    if (Object.prototype.hasOwnProperty.call(item, inputField)) {
                        const value = item[inputField];
                        if (inputField === "evidencia_fotografica" && value === null) {
                            continue;
                        }
                        cambios[column] = value === null
                            ? null
                            : (column.startsWith("coordenada_") ? String(value) : value);
                    }
                }

                const changedFields = Object.entries(cambios).filter(([field, value]) => {
                    const previous = trabajo[field];
                    if (field === "evidencia_fotografica") {
                        return Boolean(Number(previous)) !== Boolean(value);
                    }
                    if (previous === null || previous === undefined || value === null || value === undefined) {
                        return previous !== value;
                    }
                    return String(previous) !== String(value);
                });

                if (changedFields.length === 0) {
                    continue;
                }

                const setClause = changedFields.map(([field]) => `${field} = ?`).join(", ");
                await connection.query(
                    `UPDATE trabajos SET ${setClause} WHERE id = ?`,
                    [...changedFields.map(([, value]) => value), trabajo.id]
                );

                for (const [field, value] of changedFields) {
                    historial.push([
                        trabajo.id,
                        field,
                        trabajo[field] === null || trabajo[field] === undefined ? null : String(trabajo[field]),
                        value === null || value === undefined ? null : String(value),
                        usuario.id
                    ]);
                }
                auditorias.push([
                    usuario.id,
                    "SINCRONIZAR_RESULTADO",
                    "trabajos",
                    String(trabajo.id),
                    JSON.stringify({
                        resultado_previo: trabajo.resultado,
                        resultado_nuevo: item.resultado,
                        campos_modificados: changedFields.map(([field]) => field)
                    }),
                    ipOrigen
                ]);
            }

            if (historial.length > 0) {
                await connection.query(`
                    INSERT INTO historial_cambios
                        (trabajo_id, campo, valor_previo, valor_nuevo, usuario_id)
                    VALUES ?
                `, [historial]);
            }
            if (auditorias.length > 0) {
                await connection.query(`
                    INSERT INTO auditoria_operaciones
                        (usuario_id, accion, entidad, entidad_id, detalles, ip_origen)
                    VALUES ?
                `, [auditorias]);
            }

            await connection.commit();
            transactionStarted = false;
            return {
                procesados: ids,
                errores: []
            };
        } catch (error) {
            if (transactionStarted) {
                try {
                    await connection.rollback();
                } catch (rollbackError) {
                    console.error("Error al revertir sincronización de trabajos:", rollbackError);
                }
            }
            throw error;
        } finally {
            connection.release();
        }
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
