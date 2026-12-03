const pool = require("../config/database");
const { trabajoEnAlcance } = require("../middleware/permisos");
const { archivoEvidenciaLegible, guardarFotoEvidencia, retirarFotoEvidencia } = require("../services/evidencias.service");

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
    const coordenada = valor => (typeof valor === "number" || typeof valor === "string") && String(valor).trim() !== "";
    const gpsLng = Number(payload.gps_lng);

    if (!req.file || !req.file.buffer || req.file.buffer.length === 0) {
        return res.status(400).json({
            success: false,
            message: "La fotografía de evidencia es obligatoria"
        });
    }

    if (
        !coordenada(payload.gps_lat) || !coordenada(payload.gps_lng) ||
        !Number.isFinite(gpsLat) || !Number.isFinite(gpsLng) ||
        Math.abs(gpsLat) > 90 || Math.abs(gpsLng) > 180
    ) {
        return res.status(400).json({
            success: false,
            message: "Las coordenadas GPS (gps_lat, gps_lng) son obligatorias"
        });
    }

    if (req.file.buffer[0] !== 0xff || req.file.buffer[1] !== 0xd8 || req.file.buffer[2] !== 0xff) {
        return res.status(400).json({ success: false, message: "La Evidencia debe ser una imagen JPEG" });
    }

    if (!clientEventId || clientEventId.length > 64) {
        return res.status(400).json({
            success: false,
            message: "El identificador client_event_id debe tener entre 1 y 64 caracteres"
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
    let fotoUrl;
    let confirmacionIniciada = false;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [trabajos] = await connection.execute(
            "SELECT id, tipo, medidor, accion, resultado, trabajador_id, cuadrilla_id, observacion FROM trabajos WHERE id = ? LIMIT 1 FOR UPDATE",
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
        if (req.usuario.rol === "TRABAJADOR" && !trabajoEnAlcance(req.usuario, trabajo)) {
            await connection.rollback();
            return res.status(403).json({ success: false, message: "El Trabajo está fuera de tu ruta y Cuadrilla" });
        }

        const [existentes] = await connection.execute(
            "SELECT id, trabajo_id, foto_url, usuario_id FROM lecturas_ocr WHERE client_event_id = ? LIMIT 1 FOR UPDATE",
            [clientEventId]
        );

        if (existentes.length > 0) {
            if (existentes[0].trabajo_id !== trabajoId || existentes[0].usuario_id !== req.usuario.id) {
                await connection.rollback();
                return res.status(409).json({ success: false, message: "El evento requiere conciliación" });
            }
            if (!(await archivoEvidenciaLegible(existentes[0].foto_url))) {
                await connection.rollback();
                return res.status(503).json({ success: false, message: "La Evidencia del evento requiere verificación" });
            }
            await connection.commit();
            return res.status(200).json({
                success: true,
                idempotente: true,
                client_event_id: clientEventId,
                trabajo_id: trabajoId,
                lectura_ocr_id: existentes[0].id,
                foto_url: existentes[0].foto_url
            });
        }

        fotoUrl = await guardarFotoEvidencia({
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
                (trabajo_id, client_event_id, usuario_id, indice_consumo, indice_ocr_sugerido, medidor_detectado, foto_url, gps_lat, gps_lng, trabajador_id, capturado_en, observacion)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                trabajoId,
                clientEventId,
                req.usuario.id,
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

        confirmacionIniciada = true;
        await connection.commit();

        return res.status(200).json({
            success: true,
            idempotente: false,
            client_event_id: clientEventId,
            trabajo_id: trabajoId,
            lectura_ocr_id: lecturaOcrId,
            foto_url: fotoUrl,
            alerta_creada: alertaCreada
        });
    } catch (error) {
        if (connection) {
            const revertido = await connection.rollback().then(() => true, () => false);
            if (revertido && !confirmacionIniciada && fotoUrl) {
                await retirarFotoEvidencia(fotoUrl).catch(error => console.error("No se pudo retirar la Evidencia sin Cierre", error.code));
            }
        }
        console.error("Error al cerrar trabajo en terreno", error.code);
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
