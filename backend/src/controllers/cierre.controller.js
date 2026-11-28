const pool = require("../config/database");
const { guardarFotoEvidencia } = require("../services/evidencias.service");

const RESULTADOS_VALIDOS = new Set(["COMPLETADO", "FALLIDO", "PENDIENTE", "POR_REVISAR"]);

function parsearPayloadCierre(body = {}) {
    if (typeof body.datos === "string") {
        try {
            return { ...JSON.parse(body.datos), ...body };
        } catch {
            return body;
        }
    }
    if (typeof body.payload === "string") {
        try {
            return { ...JSON.parse(body.payload), ...body };
        } catch {
            return body;
        }
    }
    return body;
}

function parsearFechaMysql(valor) {
    const fecha = valor ? new Date(valor) : new Date();
    if (Number.isNaN(fecha.getTime())) {
        return null;
    }
    const mysqlDatetime = fecha.toISOString().slice(0, 19).replace("T", " ");
    return { fecha, mysqlDatetime };
}

/**
 * Cierre atómico en terreno desde Android (POST /api/trabajos/:id/cierre).
 */
async function cerrarTrabajoTerreno(req, res) {
    const trabajoId = Number(req.params.id);
    if (!Number.isInteger(trabajoId) || trabajoId <= 0) {
        return res.status(400).json({ success: false, message: "ID de trabajo no válido" });
    }

    const payload = parsearPayloadCierre(req.body);
    const clientEventId = String(payload.client_event_id || "").trim();
    const gpsLat = Number(payload.gps_lat);
    const gpsLng = Number(payload.gps_lng);

    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
        return res.status(400).json({
            success: false,
            message: "La fotografía de evidencia es obligatoria"
        });
    }

    if (
        payload.gps_lat === undefined ||
        payload.gps_lng === undefined ||
        payload.gps_lat === "" ||
        payload.gps_lng === "" ||
        !Number.isFinite(gpsLat) ||
        !Number.isFinite(gpsLng)
    ) {
        return res.status(400).json({
            success: false,
            message: "Las coordenadas GPS (gps_lat, gps_lng) son obligatorias"
        });
    }

    if (!clientEventId) {
        return res.status(400).json({
            success: false,
            message: "El identificador client_event_id es obligatorio"
        });
    }

    const fechaParsed = parsearFechaMysql(payload.cerrado_en);
    if (!fechaParsed) {
        return res.status(400).json({
            success: false,
            message: "La fecha cerrado_en no es válida"
        });
    }

    const resultado = payload.resultado ? String(payload.resultado).trim().toUpperCase() : "COMPLETADO";
    if (!RESULTADOS_VALIDOS.has(resultado)) {
        return res.status(400).json({
            success: false,
            message: "El resultado no es válido"
        });
    }

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [trabajos] = await connection.execute(
            "SELECT id, tipo, medidor, accion, resultado, trabajador_id, cuadrilla_id, observacion FROM trabajos WHERE id = ? LIMIT 1",
            [trabajoId]
        );

        if (trabajos.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                success: false,
                message: "Trabajo no encontrado"
            });
        }

        const trabajo = trabajos[0];

        const [existentes] = await connection.execute(
            "SELECT id, trabajo_id, foto_url FROM lecturas_ocr WHERE client_event_id = ? LIMIT 1",
            [clientEventId]
        );

        if (existentes.length > 0) {
            await connection.commit();
            return res.status(200).json({
                success: true,
                idempotente: true,
                trabajo_id: trabajoId,
                lectura_ocr_id: existentes[0].id,
                foto_url: existentes[0].foto_url
            });
        }

        const fotoUrl = await guardarFotoEvidencia({
            buffer: req.file.buffer,
            trabajoId,
            cerradoEnDate: fechaParsed.fecha
        });

        const trabajadorEjecutorId = req.usuario.trabajador_id ?? trabajo.trabajador_id ?? null;
        const indiceConsumo = payload.indice_consumo !== undefined && payload.indice_consumo !== ""
            ? String(payload.indice_consumo).trim()
            : null;
        const indiceOcrSugerido = payload.indice_ocr_sugerido !== undefined && payload.indice_ocr_sugerido !== ""
            ? String(payload.indice_ocr_sugerido).trim()
            : null;
        const medidorDetectado = payload.medidor_detectado !== undefined && payload.medidor_detectado !== ""
            ? String(payload.medidor_detectado).trim()
            : null;
        const numeroSello = payload.numero_sello !== undefined && payload.numero_sello !== ""
            ? String(payload.numero_sello).trim()
            : null;
        const accion = payload.accion !== undefined && payload.accion !== ""
            ? String(payload.accion).trim()
            : trabajo.accion;
        const observacion = payload.observacion !== undefined && payload.observacion !== ""
            ? String(payload.observacion).trim()
            : trabajo.observacion;

        const [insertLectura] = await connection.execute(
            `INSERT INTO lecturas_ocr
                (trabajo_id, client_event_id, indice_consumo, indice_ocr_sugerido, medidor_detectado, foto_url, gps_lat, gps_lng, trabajador_id, capturado_en, observacion)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                trabajoId,
                clientEventId,
                indiceConsumo,
                indiceOcrSugerido,
                medidorDetectado,
                fotoUrl,
                gpsLat,
                gpsLng,
                trabajadorEjecutorId,
                fechaParsed.mysqlDatetime,
                observacion
            ]
        );

        const lecturaOcrId = insertLectura.insertId;

        await connection.execute(
            `UPDATE trabajos
             SET origen_cierre = 'ANDROID',
                 cerrado_en = ?,
                 numero_sello = ?,
                 accion = ?,
                 resultado = ?,
                 trabajador_id = ?,
                 observacion = ?
             WHERE id = ?`,
            [
                fechaParsed.mysqlDatetime,
                numeroSello,
                accion,
                resultado,
                trabajadorEjecutorId,
                observacion,
                trabajoId
            ]
        );

        const medidorActual = String(trabajo.medidor || "").trim();
        let alertaCreada = null;
        if (medidorDetectado) {
            if (!medidorActual) {
                alertaCreada = "MEDIDOR_NUEVO";
                await connection.execute(
                    `INSERT INTO alertas_discrepancia
                        (trabajo_id, lectura_ocr_id, tipo_alerta, estado, valor_excel, valor_terreno)
                     VALUES (?, ?, 'MEDIDOR_NUEVO', 'PENDIENTE', ?, ?)`,
                    [trabajoId, lecturaOcrId, null, medidorDetectado]
                );
            } else if (medidorDetectado.toUpperCase() !== medidorActual.toUpperCase()) {
                alertaCreada = "MEDIDOR_DISCREPANTE";
                await connection.execute(
                    `INSERT INTO alertas_discrepancia
                        (trabajo_id, lectura_ocr_id, tipo_alerta, estado, valor_excel, valor_terreno)
                     VALUES (?, ?, 'MEDIDOR_DISCREPANTE', 'PENDIENTE', ?, ?)`,
                    [trabajoId, lecturaOcrId, medidorActual, medidorDetectado]
                );
            }
        }

        await connection.commit();

        return res.status(200).json({
            success: true,
            idempotente: false,
            trabajo_id: trabajoId,
            lectura_ocr_id: lecturaOcrId,
            foto_url: fotoUrl,
            alerta_creada: alertaCreada
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }
        console.error("Error al cerrar trabajo en terreno:", error);
        return res.status(500).json({
            success: false,
            message: "Error interno al registrar el cierre"
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

module.exports = {
    cerrarTrabajoTerreno
};
