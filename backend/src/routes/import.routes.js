
const express = require("express");
const multer = require("multer");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs/promises");
const pool = require("../config/database");
const { procesarExcel } = require("../services/excel.service");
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
        fileSize: 100 * 1024 * 1024
    },
    fileFilter: (req, file, callback) => {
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

router.post(
    "/preview",
    verificarToken,
    permitirRoles("ADMIN"),
    (req, res, next) => {
        upload.single("archivo")(req, res, error => {
            if (error) {
                return res.status(400).json({
                    success: false,
                    message: error.message
                });
            }

            next();
        });
    },
    async (req, res) => {
        let connection;
        let filePath;

        try {
            if (!req.file) {
                return res.status(400).json({
                    success: false,
                    message: "Debes seleccionar un archivo Excel"
                });
            }

            filePath = req.file.path;

            const tipo = String(req.body.tipo || "LECTURA")
                .trim()
                .toUpperCase() || "LECTURA";

            let resultado;
            try {
                resultado = procesarExcel(filePath, tipo);
            } catch (error) {
                return res.status(400).json({
                    success: false,
                    message: error.message
                });
            }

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

            for (const registro of resultado.registros) {
                if (registro.errores.length > 0) {
                    registrosError += 1;
                    continue;
                }

                let cuadrillaId = null;
                let trabajadorId = null;

                if (tipo === "LECTURA") {
                    if (registro.nombre_lector) {
                        const codigoLector = registro.cod_lector || registro.nombre_lector;
                        const [trabajadores] = await connection.execute(
                            `SELECT id FROM trabajadores
                             WHERE rut = ? OR nombre = ?
                             LIMIT 1`,
                            [codigoLector, registro.nombre_lector]
                        );

                        if (trabajadores.length > 0) {
                            trabajadorId = trabajadores[0].id;
                        } else {
                            const [nuevoTrabajador] = await connection.execute(
                                `INSERT INTO trabajadores (rut, nombre)
                                 VALUES (?, ?)`,
                                [registro.cod_lector || null, registro.nombre_lector]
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
                            cuadrilla_id, estado_plataforma, estado_respuesta, resultado
                     FROM trabajos
                     WHERE tipo = ? AND aviso = ?
                     LIMIT 1`,
                    [registro.tipo, registro.aviso]
                );

                await connection.execute(
                    `INSERT INTO trabajos
                        (cuenta_contrato, aviso, fecha, hora, tipo, accion,
                         cuadrilla_id, trabajador_id, estado_plataforma, estado_respuesta,
                         direccion, localidad, medidor, coordenada_x, coordenada_y,
                         resultado, importacion_id)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                     ON DUPLICATE KEY UPDATE
                        cuenta_contrato = VALUES(cuenta_contrato),
                        fecha = VALUES(fecha),
                        hora = VALUES(hora),
                        accion = VALUES(accion),
                        ${tipo === "LECTURA"
                            ? "trabajador_id = VALUES(trabajador_id),"
                            : "cuadrilla_id = VALUES(cuadrilla_id),"}
                        estado_plataforma = VALUES(estado_plataforma),
                        estado_respuesta = VALUES(estado_respuesta),
                        direccion = VALUES(direccion),
                        localidad = VALUES(localidad),
                        medidor = VALUES(medidor),
                        coordenada_x = VALUES(coordenada_x),
                        coordenada_y = VALUES(coordenada_y),
                        resultado = VALUES(resultado),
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
                        importacion.insertId
                    ]
                );

                if (existentes.length > 0) {
                    actualizados += 1;
                }
                registrosValidos += 1;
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
                await connection.rollback();
            }

            console.error("Error al importar Excel:", error);
            res.status(500).json({
                success: false,
                message: "No se pudo guardar el archivo. Intenta nuevamente o contacta al administrador."
            });
        } finally {
            if (filePath) {
                try {
                    await fs.unlink(filePath);
                } catch (error) {
                    if (error.code !== "ENOENT") {
                        console.error("Error al eliminar archivo temporal:", error);
                    }
                }
            }

            if (connection) {
                connection.release();
            }
        }
    }
);

module.exports = router;