
const express = require("express");
const { permisos } = require("../middleware/permisos");
const { limitarFrecuencia } = require("../middleware/frecuencia");
const { MAX_ARCHIVO } = require("../services/planilla-limites");
const multer = require("multer");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs/promises");
const pool = require("../config/database");
const { procesarExcel, normalizarTexto, PlanillaInvalida } = require("../services/excel.service");

const ESTADOS_PLATAFORMA_INTERMEDIOS = new Set([
    "EN RUTA",
    "ASIGNADO",
    "EN PLANIFICACION"
]);

async function registrarAlertasSiConflictoAndroid(
    connection,
    { existente, registro, cuadrillaId, importacionId }
) {
    if (!existente || existente.origen_cierre !== "ANDROID") {
        return;
    }

    const estadoPlataformaNorm = normalizarTexto(registro.estado_plataforma);
    const esEstadoIntermedio =
        registro.resultado === "PENDIENTE" ||
        ESTADOS_PLATAFORMA_INTERMEDIOS.has(estadoPlataformaNorm);

    if (!esEstadoIntermedio && registro.resultado !== existente.resultado) {
        await connection.execute(
            `INSERT INTO alertas_discrepancia
                (trabajo_id, importacion_id, tipo_alerta, estado, valor_excel, valor_terreno)
             VALUES (?, ?, ?, 'PENDIENTE', ?, ?)`,
            [
                existente.id,
                importacionId,
                "CONFLICTO_RESULTADO",
                registro.resultado,
                existente.resultado
            ]
        );
    }

    if (
        cuadrillaId !== null &&
        existente.cuadrilla_id !== null &&
        Number(cuadrillaId) !== Number(existente.cuadrilla_id)
    ) {
        await connection.execute(
            `INSERT INTO alertas_discrepancia
                (trabajo_id, importacion_id, tipo_alerta, estado, valor_excel, valor_terreno)
             VALUES (?, ?, ?, 'PENDIENTE', ?, ?)`,
            [
                existente.id,
                importacionId,
                "CONFLICTO_CUADRILLA",
                String(cuadrillaId),
                String(existente.cuadrilla_id)
            ]
        );
    }
}
const {
    verificarToken,
    permitirRoles
} = require("../middleware/auth.middleware");

const router = express.Router();

const upload = multer({
    storage: multer.diskStorage({
        destination: (_req, _file, callback) => {
            callback(null, os.tmpdir());
        },
        filename: (_req, file, callback) => {
            callback(
                null,
                `import-${Date.now()}-${crypto.randomUUID()}${path.extname(file.originalname)}`
            );
        }
    }),
    limits: {
        fileSize: MAX_ARCHIVO,
        files: 1,
        fields: 1,
        fieldSize: 100,
        parts: 3
    },
    fileFilter: (_req, file, callback) => {
        const nombre = file.originalname.toLowerCase();

        const valido =
            nombre.endsWith(".xlsx") ||
            nombre.endsWith(".xls");

        if (!valido) {
            return callback(
                new Error("Solo se permiten archivos .xlsx o .xls")
            );
        }

        callback(null, true);
    }
});

const limitarImportacion = limitarFrecuencia({ maximo: 12, ventanaMs: 10 * 60_000,
    clave: req => req.usuario.id, mensaje: "Demasiadas solicitudes de Importación. Intenta más tarde." });
let importacionesEnCurso = 0;

function cargarArchivo(req, res, next) {
    if (importacionesEnCurso >= 2) {
        res.set("Retry-After", "30");
        return res.status(429).json({ success: false, message: "Hay importaciones en curso. Intenta más tarde." });
    }
    importacionesEnCurso++;
    res.once("close", () => { importacionesEnCurso--; });
    upload.single("archivo")(req, res, error => {
        if (error?.code === "LIMIT_FILE_SIZE") return next(error);
        if (error) return res.status(400).json({ success: false, message: "Archivo o formulario de Importación no válido" });
        next();
    });
}

function leerPlanilla(req, res) {
    if (!req.file) {
        res.status(400).json({ success: false, message: "Debes seleccionar un archivo Excel" });
        return null;
    }
    const tipo = String(req.body.tipo || "LECTURA").trim().toUpperCase() || "LECTURA";
    if (!["CORTE", "REPOSICION", "LECTURA"].includes(tipo)) {
        res.status(400).json({ success: false, message: "Tipo de Trabajo no válido" });
        return null;
    }
    try {
        return { tipo, resultado: procesarExcel(req.file.path, tipo) };
    } catch (error) {
        const message = error instanceof PlanillaInvalida ? error.message : "No se pudo leer la planilla Excel.";
        res.status(400).json({ success: false, message });
        return null;
    }
}

async function limpiarArchivo(filePath) {
    if (!filePath) return;
    try {
        await fs.unlink(filePath);
    } catch (error) {
        if (error.code !== "ENOENT") console.error("Error al retirar planilla temporal", error.code);
    }
}

router.post("/validar", verificarToken, permitirRoles(...permisos.importacion), limitarImportacion, cargarArchivo, async (req, res) => {
    try {
        const planilla = leerPlanilla(req, res);
        if (!planilla) return;
        const { tipo, resultado } = planilla;
        const total = resultado.registros.length;
        const rechazados = resultado.registros.filter(registro => registro.errores.length > 0).length;
        const resumen = { total, registros_validos: total - rechazados, registros_error: rechazados };
        if (tipo === "LECTURA") {
            resumen.observaciones = resultado.registros.filter(registro => !registro.errores.length && registro.observacion).length;
        }
        res.status(rechazados === total ? 422 : 200).json({
            success: rechazados < total,
            archivo: req.file.originalname,
            tipo,
            resumen,
            message: rechazados === total ? "La planilla no contiene filas válidas." : "Validación de formato y filas completada."
        });
    } finally {
        await limpiarArchivo(req.file?.path);
    }
});

router.post("/preview", verificarToken, permitirRoles(...permisos.importacion), limitarImportacion, cargarArchivo, async (req, res) => {
        let connection;
        try {
            const planilla = leerPlanilla(req, res);
            if (!planilla) return;
            const { tipo, resultado } = planilla;

            connection = await pool.getConnection();
            await connection.beginTransaction();

            const [importacion] = await connection.execute(
                `INSERT INTO importaciones
                    (nombre_archivo, tipo_archivo, usuario_id, total_registros, estado)
                 VALUES (?, ?, ?, ?, 'PROCESANDO')`,
                [
                    req.file.originalname,
                    tipo,
                    req.usuario.id,
                    resultado.registros.length
                ]
            );

            let registrosValidos = 0;
            let registrosError = 0;
            let actualizados = 0;
            let protegidos = 0;
            let observaciones = 0;

            for (const registro of resultado.registros) {
                if (registro.errores.length > 0) {
                    registrosError += 1;
                    continue;
                }

                let cuadrillaId = null;
                let trabajadorId = null;

                if (tipo === "LECTURA") {
                    if (registro.nombre_lector || registro.cod_lector) {
                        const codigoLector = registro.cod_lector || registro.nombre_lector;
                        const nombreLector = registro.nombre_lector || registro.cod_lector;
                        const [trabajadores] = await connection.execute(
                            `SELECT id, cuadrilla_id FROM trabajadores
                             WHERE rut = ? OR nombre = ?
                             LIMIT 1`,
                            [codigoLector, nombreLector]
                        );

                        if (trabajadores.length > 0) {
                            trabajadorId = trabajadores[0].id;
                            cuadrillaId = trabajadores[0].cuadrilla_id ?? null;
                        } else {
                            const [nuevoTrabajador] = await connection.execute(
                                `INSERT INTO trabajadores (rut, nombre)
                                 VALUES (?, ?)`,
                                [registro.cod_lector || null, nombreLector]
                            );
                            trabajadorId = nuevoTrabajador.insertId;
                        }
                    }
                } else {
                    const valorCuadrilla = String(registro.cuadrilla).trim();
                    const esId = /^\d+$/.test(valorCuadrilla);
                    const columnaCuadrilla = esId ? "id" : "nombre";

                    let [cuadrillas] = await connection.execute(
                        `SELECT id FROM cuadrillas
                         WHERE ${columnaCuadrilla} = ?
                         LIMIT 1`,
                        [esId ? Number(valorCuadrilla) : valorCuadrilla]
                    );

                    if (cuadrillas.length > 0) {
                        cuadrillaId = cuadrillas[0].id;
                    } else {
                        const nombreACrear = esId
                            ? `Cuadrilla ${valorCuadrilla}`
                            : valorCuadrilla;
                        const [nuevaCuadrilla] = await connection.execute(
                            `INSERT INTO cuadrillas (nombre, activa)
                             VALUES (?, TRUE)`,
                            [nombreACrear]
                        );
                        cuadrillaId = nuevaCuadrilla.insertId;
                    }
                }

                const [existentes] = await connection.execute(
                    `SELECT id, cuenta_contrato, fecha, hora, accion,
                            cuadrilla_id, trabajador_id, estado_plataforma, estado_respuesta,
                            resultado, origen_cierre
                     FROM trabajos
                     WHERE tipo = ? AND aviso = ?
                     LIMIT 1 FOR UPDATE`,
                    [registro.tipo, registro.aviso]
                );

                const existente = existentes[0] || null;
                if (existente?.origen_cierre === "ANDROID") protegidos += 1;

                await registrarAlertasSiConflictoAndroid(connection, {
                    existente,
                    registro,
                    cuadrillaId,
                    importacionId: importacion.insertId
                });

                await connection.execute(
                    `INSERT INTO trabajos
                        (cuenta_contrato, aviso, fecha, hora, tipo, accion,
                         cuadrilla_id, trabajador_id, estado_plataforma, estado_respuesta,
                         direccion, localidad, medidor, coordenada_x, coordenada_y,
                         resultado, observacion, origen_cierre, cerrado_en, importacion_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'EXCEL', NULL, ?)
                     ON DUPLICATE KEY UPDATE
                        cuenta_contrato = VALUES(cuenta_contrato),
                        fecha = VALUES(fecha),
                        hora = VALUES(hora),
                        accion = IF(origen_cierre = 'ANDROID', accion, VALUES(accion)),
                        cuadrilla_id = IF(origen_cierre = 'ANDROID', cuadrilla_id, VALUES(cuadrilla_id)),
                        ${tipo === "LECTURA"
                            ? "trabajador_id = IF(origen_cierre = 'ANDROID', trabajador_id, VALUES(trabajador_id)),"
                            : ""}
                        estado_plataforma = IF(origen_cierre = 'ANDROID', estado_plataforma, VALUES(estado_plataforma)),
                        estado_respuesta = IF(origen_cierre = 'ANDROID', estado_respuesta, VALUES(estado_respuesta)),
                        direccion = VALUES(direccion),
                        localidad = VALUES(localidad),
                        medidor = IF(origen_cierre = 'ANDROID', medidor, VALUES(medidor)),
                        coordenada_x = VALUES(coordenada_x),
                        coordenada_y = VALUES(coordenada_y),
                        resultado = IF(origen_cierre = 'ANDROID', resultado, VALUES(resultado)),
                        observacion = IF(origen_cierre = 'ANDROID', observacion, VALUES(observacion)),
                        origen_cierre = IF(origen_cierre = 'ANDROID', origen_cierre, VALUES(origen_cierre)),
                        cerrado_en = IF(origen_cierre = 'ANDROID', cerrado_en, VALUES(cerrado_en)),
                        importacion_id = VALUES(importacion_id)`,
                    [
                        registro.cuenta_contrato,
                        registro.aviso,
                        registro.fecha,
                        registro.hora,
                        registro.tipo,
                        registro.accion || null,
                        cuadrillaId,
                        trabajadorId,
                        registro.estado_plataforma,
                        registro.estado_respuesta,
                        registro.direccion || null,
                        registro.localidad || null,
                        registro.medidor || null,
                        registro.coordenada_x || null,
                        registro.coordenada_y || null,
                        registro.resultado,
                        registro.observacion || null,
                        importacion.insertId
                    ]
                );

                if (existente) {
                    actualizados += 1;
                }
                registrosValidos += 1;
                if (registro.observacion) observaciones += 1;
            }

            const estadoImportacion = registrosValidos > 0
                ? "COMPLETADA"
                : "FALLIDA";
            await connection.execute(
                `UPDATE importaciones
                 SET registros_validos = ?, registros_error = ?, estado = ?
                 WHERE id = ?`,
                [registrosValidos, registrosError, estadoImportacion, importacion.insertId]
            );

            await connection.commit();

            const resumen = {
                total: resultado.registros.length,
                insertados: registrosValidos - actualizados,
                actualizados,
                protegidos,
                ...(tipo === "LECTURA" && { observaciones }),
                omitidos: registrosError,
                registros_validos: registrosValidos,
                registros_error: registrosError,
                ...resultado.resumen
            };

            if (registrosValidos === 0) {
                return res.status(422).json({
                    success: false,
                    message: `No se importaron registros. Se rechazaron ${registrosError} filas; verifica que el archivo corresponda al formato ${tipo} y que sus datos estén completos.`,
                    archivo: req.file.originalname,
                    tipo,
                    resumen
                });
            }

            return res.json({
                success: true,
                message: registrosError > 0
                    ? `Importación parcial: ${registrosValidos} registros guardados y ${registrosError} filas rechazadas.`
                    : `Archivo importado correctamente: ${registrosValidos} registros guardados.`,
                archivo: req.file.originalname,
                tipo,
                importacion_id: importacion.insertId,
                resumen
            });
        } catch (error) {
            if (connection) {
                await connection.rollback().catch(() => {});
            }

            console.error("Error al importar Excel", error.code);
            res.status(500).json({
                success: false,
                message: "No se pudo guardar el archivo. Intenta nuevamente o contacta al administrador."
            });
        } finally {
            await limpiarArchivo(req.file?.path);

            if (connection) {
                connection.release();
            }
        }
    }
);

module.exports = router;
