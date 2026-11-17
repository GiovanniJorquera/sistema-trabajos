const pool = require("../config/database");
const { procesarExcel } = require("./excel.service");

class ImportadorTrabajosService {
    constructor(dbPool = pool) {
        this.pool = dbPool;
    }

    /**
     * Importa y procesa un archivo Excel de trabajos (LECTURA, CORTE, REPOSICION).
     * Ejecuta resolución de personal en lote, inserción/actualización con
     * detección de cambios para historial_cambios (Regla 4) y actualiza métricas.
     *
     * @param {Object} params
     * @param {string|Buffer} params.origen - Ruta del archivo o buffer
     * @param {string} params.nombreArchivo - Nombre original del archivo
     * @param {string} params.tipo - 'LECTURA' | 'CORTE' | 'REPOSICION'
     * @param {number} params.usuarioId - ID del usuario que ejecuta la importación
     * @returns {Promise<Object>} Resumen y payload de respuesta
     */
    async importar({ origen, nombreArchivo, tipo = "LECTURA", usuarioId }) {
        const tipoNormalizado = String(tipo || "LECTURA").trim().toUpperCase();
        if (!["LECTURA", "CORTE", "REPOSICION"].includes(tipoNormalizado)) {
            const error = new Error(`Tipo de trabajo no soportado: '${tipo}'`);
            error.status = 400;
            throw error;
        }

        // 1. Parsear el archivo Excel con el servicio de lectura
        const parsed = procesarExcel(origen, tipoNormalizado);
        const registros = parsed.registros || [];

        const connection = await this.pool.getConnection();
        await connection.beginTransaction();

        try {
            // 2. Registrar la importación en estado PROCESANDO
            const [importacionResult] = await connection.execute(
                `INSERT INTO importaciones
                    (nombre_archivo, tipo_archivo, usuario_id, total_registros, estado)
                 VALUES (?, ?, ?, ?, 'PROCESANDO')`,
                [nombreArchivo, tipoNormalizado, usuarioId || null, registros.length]
            );
            const importacionId = importacionResult.insertId;

            // 3. Separar registros válidos y con error
            const filasValidas = [];
            let registrosError = 0;

            for (const r of registros) {
                if (r.errores && r.errores.length > 0) {
                    registrosError++;
                } else {
                    filasValidas.push(r);
                }
            }

            let actualizados = 0;
            let insertados = 0;

            if (filasValidas.length > 0) {
                // 4. Resolución en lote de personal (cuadrilla o trabajador según tipo)
                const { cuadrillaMap, trabajadorMap } = await this._resolverPersonal(
                    connection,
                    tipoNormalizado,
                    filasValidas
                );

                // 5. Asignar los IDs de personal a cada fila válida
                for (const fila of filasValidas) {
                    if (tipoNormalizado === "LECTURA") {
                        const key = String(fila.cod_lector || fila.nombre_lector || "").trim();
                        fila.trabajador_id = trabajadorMap.get(key) || null;
                        fila.cuadrilla_id = null;
                    } else {
                        const key = String(fila.cuadrilla || "").trim();
                        fila.cuadrilla_id = cuadrillaMap.get(key) || null;
                        fila.trabajador_id = null;
                    }
                }

                // 6. Consultar trabajos existentes por (tipo, aviso) para detectar cambios y registrar historial_cambios
                const avisos = Array.from(new Set(filasValidas.map(f => f.aviso).filter(Boolean)));
                const existentesMap = await this._obtenerTrabajosExistentes(
                    connection,
                    tipoNormalizado,
                    avisos
                );

                // 7. Comparar y preparar registros de historial_cambios (Regla 4)
                const cambiosHistorial = [];
                for (const fila of filasValidas) {
                    const existente = existentesMap.get(fila.aviso);
                    if (existente) {
                        actualizados++;
                        this._detectarCambios(existente, fila, importacionId, usuarioId, cambiosHistorial);
                    } else {
                        insertados++;
                    }
                }

                // 8. Insertar registros de auditoría en historial_cambios
                if (cambiosHistorial.length > 0) {
                    await this._guardarHistorialCambios(connection, cambiosHistorial);
                }

                // 9. Upsert masivo en lotes (batch) aprovechando UNIQUE KEY uk_tipo_aviso
                await this._upsertTrabajos(connection, tipoNormalizado, filasValidas, importacionId);
            }

            const registrosValidos = filasValidas.length;
            const estadoImportacion = registrosValidos > 0 ? "COMPLETADA" : "FALLIDA";

            // 10. Actualizar métricas finales de la importación
            await connection.execute(
                `UPDATE importaciones
                 SET registros_validos = ?, registros_error = ?, estado = ?
                 WHERE id = ?`,
                [registrosValidos, registrosError, estadoImportacion, importacionId]
            );

            await connection.commit();

            // 11. Armar resumen estandarizado conservando compatibilidad total con Angular
            const resumen = {
                total: registros.length,
                insertados,
                actualizados,
                omitidos: registrosError,
                registros_validos: registrosValidos,
                registros_error: registrosError,
                ...(parsed.resumen || {})
            };

            const mensaje = registrosValidos === 0
                ? `No se importaron registros. Se rechazaron ${registrosError} filas; verifica que el archivo corresponda al formato ${tipoNormalizado} y que sus datos estén completos.`
                : registrosError > 0
                    ? `Importación parcial: ${registrosValidos} registros guardados y ${registrosError} filas rechazadas.`
                    : `Archivo importado correctamente: ${registrosValidos} registros guardados.`;

            return {
                importacionId,
                registrosValidos,
                registrosError,
                insertados,
                actualizados,
                resumen,
                respuestaHttp: {
                    success: registrosValidos > 0,
                    message: mensaje,
                    archivo: nombreArchivo,
                    tipo: tipoNormalizado,
                    importacion_id: importacionId,
                    resumen
                }
            };
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    /**
     * Resuelve cuadrillas o trabajadores en lote para evitar consultas N+1 en bucle.
     */
    async _resolverPersonal(connection, tipo, filas) {
        const cuadrillaMap = new Map();
        const trabajadorMap = new Map();

        if (tipo === "LECTURA") {
            const lectoresUnicos = new Map();
            for (const f of filas) {
                const key = String(f.cod_lector || f.nombre_lector || "").trim();
                if (key && !lectoresUnicos.has(key)) {
                    lectoresUnicos.set(key, { rut: f.cod_lector || null, nombre: f.nombre_lector });
                }
            }

            if (lectoresUnicos.size > 0) {
                const ruts = [];
                const nombres = [];
                for (const l of lectoresUnicos.values()) {
                    if (l.rut) ruts.push(l.rut);
                    if (l.nombre) nombres.push(l.nombre);
                }

                const [encontrados] = await connection.query(
                    `SELECT id, rut, nombre FROM trabajadores
                     WHERE rut IN (?) OR nombre IN (?)`,
                    [ruts.length ? ruts : [""], nombres.length ? nombres : [""]]
                );

                for (const t of encontrados) {
                    if (t.rut) trabajadorMap.set(String(t.rut).trim(), t.id);
                    if (t.nombre) trabajadorMap.set(String(t.nombre).trim(), t.id);
                }

                // Insertar los faltantes
                for (const [key, l] of lectoresUnicos.entries()) {
                    if (!trabajadorMap.has(key)) {
                        const [res] = await connection.execute(
                            `INSERT INTO trabajadores (rut, nombre) VALUES (?, ?)`,
                            [l.rut, l.nombre]
                        );
                        trabajadorMap.set(key, res.insertId);
                        if (l.rut) trabajadorMap.set(String(l.rut).trim(), res.insertId);
                        if (l.nombre) trabajadorMap.set(String(l.nombre).trim(), res.insertId);
                    }
                }
            }
        } else {
            // CORTE / REPOSICION: Resolver cuadrillas
            const cuadrillasUnicas = new Set();
            for (const f of filas) {
                const c = String(f.cuadrilla || "").trim();
                if (c) cuadrillasUnicas.add(c);
            }

            if (cuadrillasUnicas.size > 0) {
                const ids = [];
                const nombres = [];
                for (const c of cuadrillasUnicas) {
                    if (/^\d+$/.test(c)) {
                        ids.push(Number(c));
                    } else {
                        nombres.push(c);
                    }
                }

                const [encontradas] = await connection.query(
                    `SELECT id, nombre FROM cuadrillas
                     WHERE id IN (?) OR nombre IN (?)`,
                    [ids.length ? ids : [-1], nombres.length ? nombres : [""]]
                );

                for (const c of encontradas) {
                    cuadrillaMap.set(String(c.id), c.id);
                    cuadrillaMap.set(String(c.nombre).trim(), c.id);
                }

                // Crear cuadrillas no encontradas
                for (const c of cuadrillasUnicas) {
                    if (!cuadrillaMap.has(c)) {
                        const nombreACrear = /^\d+$/.test(c) ? `Cuadrilla ${c}` : c;
                        const [res] = await connection.execute(
                            `INSERT INTO cuadrillas (nombre, activa) VALUES (?, TRUE)`,
                            [nombreACrear]
                        );
                        cuadrillaMap.set(c, res.insertId);
                    }
                }
            }
        }

        return { cuadrillaMap, trabajadorMap };
    }

    /**
     * Obtiene los trabajos existentes en lotes para cotejar cambios.
     */
    async _obtenerTrabajosExistentes(connection, tipo, avisos) {
        const mapa = new Map();
        if (avisos.length === 0) return mapa;

        const CHUNK_SIZE = 1000;
        for (let i = 0; i < avisos.length; i += CHUNK_SIZE) {
            const chunk = avisos.slice(i, i + CHUNK_SIZE);
            const [rows] = await connection.query(
                `SELECT id, aviso, tipo, cuenta_contrato, fecha, hora, accion,
                        cuadrilla_id, trabajador_id, estado_plataforma, estado_respuesta,
                        direccion, localidad, medidor, resultado
                 FROM trabajos
                 WHERE tipo = ? AND aviso IN (?)`,
                [tipo, chunk]
            );

            for (const r of rows) {
                mapa.set(String(r.aviso).trim(), r);
            }
        }

        return mapa;
    }

    /**
     * Compara los valores previos y nuevos y registra discrepancias para historial_cambios (Regla 4).
     */
    _detectarCambios(existente, fila, importacionId, usuarioId, acumulador) {
        const campos = [
            { clave: "accion", anterior: existente.accion, nuevo: fila.accion },
            { clave: "resultado", anterior: existente.resultado, nuevo: fila.resultado },
            { clave: "fecha", anterior: existente.fecha, nuevo: fila.fecha },
            { clave: "hora", anterior: existente.hora, nuevo: fila.hora },
            { clave: "estado_plataforma", anterior: existente.estado_plataforma, nuevo: fila.estado_plataforma },
            { clave: "estado_respuesta", anterior: existente.estado_respuesta, nuevo: fila.estado_respuesta },
            { clave: "cuadrilla_id", anterior: existente.cuadrilla_id, nuevo: fila.cuadrilla_id },
            { clave: "trabajador_id", anterior: existente.trabajador_id, nuevo: fila.trabajador_id },
            { clave: "direccion", anterior: existente.direccion, nuevo: fila.direccion },
            { clave: "localidad", anterior: existente.localidad, nuevo: fila.localidad },
            { clave: "medidor", anterior: existente.medidor, nuevo: fila.medidor }
        ];

        for (const c of campos) {
            const valAnt = c.anterior === null || c.anterior === undefined ? "" : String(c.anterior).trim();
            const valNue = c.nuevo === null || c.nuevo === undefined ? "" : String(c.nuevo).trim();

            if (valAnt !== valNue) {
                acumulador.push([
                    existente.id,
                    c.clave,
                    valAnt || null,
                    valNue || null,
                    importacionId,
                    usuarioId || null
                ]);
            }
        }
    }

    /**
     * Guarda los cambios detectados en historial_cambios en lotes.
     */
    async _guardarHistorialCambios(connection, cambios) {
        const CHUNK_SIZE = 500;
        for (let i = 0; i < cambios.length; i += CHUNK_SIZE) {
            const chunk = cambios.slice(i, i + CHUNK_SIZE);
            await connection.query(
                `INSERT INTO historial_cambios
                    (trabajo_id, campo, valor_previo, valor_nuevo, importacion_id, usuario_id)
                 VALUES ?`,
                [chunk]
            );
        }
    }

    /**
     * Ejecuta el upsert masivo en lotes aprovechando el índice UNIQUE KEY uk_tipo_aviso.
     */
    async _upsertTrabajos(connection, tipo, filas, importacionId) {
        const CHUNK_SIZE = 400;

        for (let i = 0; i < filas.length; i += CHUNK_SIZE) {
            const chunk = filas.slice(i, i + CHUNK_SIZE);

            const valores = chunk.map(r => [
                r.cuenta_contrato || null,
                r.aviso,
                r.fecha || null,
                r.hora || null,
                r.tipo,
                r.accion || null,
                r.cuadrilla_id || null,
                r.trabajador_id || null,
                r.estado_plataforma || null,
                r.estado_respuesta || null,
                r.direccion || null,
                r.localidad || null,
                r.medidor || null,
                r.coordenada_x || null,
                r.coordenada_y || null,
                r.resultado,
                importacionId
            ]);

            const updateClause = tipo === "LECTURA"
                ? `cuenta_contrato = VALUES(cuenta_contrato),
                   fecha = VALUES(fecha),
                   hora = VALUES(hora),
                   accion = VALUES(accion),
                   trabajador_id = VALUES(trabajador_id),
                   estado_plataforma = VALUES(estado_plataforma),
                   estado_respuesta = VALUES(estado_respuesta),
                   direccion = VALUES(direccion),
                   localidad = VALUES(localidad),
                   medidor = VALUES(medidor),
                   coordenada_x = VALUES(coordenada_x),
                   coordenada_y = VALUES(coordenada_y),
                   resultado = VALUES(resultado),
                   importacion_id = VALUES(importacion_id)`
                : `cuenta_contrato = VALUES(cuenta_contrato),
                   fecha = VALUES(fecha),
                   hora = VALUES(hora),
                   accion = VALUES(accion),
                   cuadrilla_id = VALUES(cuadrilla_id),
                   estado_plataforma = VALUES(estado_plataforma),
                   estado_respuesta = VALUES(estado_respuesta),
                   direccion = VALUES(direccion),
                   localidad = VALUES(localidad),
                   medidor = VALUES(medidor),
                   coordenada_x = VALUES(coordenada_x),
                   coordenada_y = VALUES(coordenada_y),
                   resultado = VALUES(resultado),
                   importacion_id = VALUES(importacion_id)`;

            await connection.query(
                `INSERT INTO trabajos
                    (cuenta_contrato, aviso, fecha, hora, tipo, accion,
                     cuadrilla_id, trabajador_id, estado_plataforma, estado_respuesta,
                     direccion, localidad, medidor, coordenada_x, coordenada_y,
                     resultado, importacion_id)
                 VALUES ?
                 ON DUPLICATE KEY UPDATE ${updateClause}`,
                [valores]
            );
        }
    }
}

module.exports = new ImportadorTrabajosService();
module.exports.ImportadorTrabajosService = ImportadorTrabajosService;
