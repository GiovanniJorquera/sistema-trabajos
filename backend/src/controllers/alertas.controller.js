const pool = require("../config/database");

const ESTADOS_ALERTA_VALIDOS = new Set(["PENDIENTE", "RESUELTA", "DESCARTADA"]);
const TIPOS_ALERTA_VALIDOS = new Set([
    "MEDIDOR_DISCREPANTE",
    "MEDIDOR_NUEVO",
    "CONFLICTO_RESULTADO",
    "CONFLICTO_CUADRILLA"
]);
const ACCIONES_RESOLUCION_VALIDAS = new Set([
    "APROBAR_MEDIDOR",
    "DESCARTAR",
    "MANTENER_TERRENO",
    "ACEPTAR_EXCEL",
    "REABRIR_TRABAJO"
]);

/**
 * Lista alertas de discrepancia filtrables por estado y tipo_alerta,
 * incluyendo datos del trabajo, evidencia OCR y conteo de pendientes.
 */
async function obtenerAlertas(req, res) {
    try {
        const estado = req.query.estado ? String(req.query.estado).trim().toUpperCase() : null;
        const tipoAlerta = req.query.tipo_alerta ? String(req.query.tipo_alerta).trim().toUpperCase() : null;

        if (estado && !ESTADOS_ALERTA_VALIDOS.has(estado)) {
            return res.status(400).json({ success: false, message: "Estado de alerta no válido" });
        }
        if (tipoAlerta && !TIPOS_ALERTA_VALIDOS.has(tipoAlerta)) {
            return res.status(400).json({ success: false, message: "Tipo de alerta no válido" });
        }

        let sql = `
            SELECT
                a.id,
                a.trabajo_id,
                a.importacion_id,
                a.lectura_ocr_id,
                a.tipo_alerta,
                a.estado,
                a.valor_excel,
                a.valor_terreno,
                a.resolucion,
                a.observacion_supervisor,
                a.resuelto_por_usuario_id,
                a.resuelto_en,
                a.created_at,
                t.cuenta_contrato,
                t.aviso,
                t.tipo,
                t.direccion,
                t.localidad,
                t.medidor,
                t.resultado,
                t.accion,
                t.origen_cierre,
                t.cerrado_en,
                t.numero_sello,
                t.cuadrilla_id,
                c.nombre AS cuadrilla_nombre,
                t.trabajador_id,
                tr.nombre AS trabajador_nombre,
                lo.foto_url,
                lo.indice_consumo,
                lo.indice_ocr_sugerido,
                lo.medidor_detectado,
                lo.gps_lat,
                lo.gps_lng,
                lo.capturado_en,
                lo.observacion AS lectura_observacion
            FROM alertas_discrepancia a
            JOIN trabajos t ON t.id = a.trabajo_id
            LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
            LEFT JOIN trabajadores tr ON tr.id = t.trabajador_id
            LEFT JOIN lecturas_ocr lo ON lo.id = COALESCE(
                a.lectura_ocr_id,
                (
                    SELECT lo2.id
                    FROM lecturas_ocr lo2
                    WHERE lo2.trabajo_id = t.id
                    ORDER BY lo2.id DESC
                    LIMIT 1
                )
            )
            WHERE 1=1
        `;
        const params = [];

        if (estado) {
            sql += " AND a.estado = ?";
            params.push(estado);
        }
        if (tipoAlerta) {
            sql += " AND a.tipo_alerta = ?";
            params.push(tipoAlerta);
        }

        sql += " ORDER BY (a.estado = 'PENDIENTE') DESC, a.created_at DESC, a.id DESC";

        const [[conteoRow], [rows]] = await Promise.all([
            pool.query("SELECT COUNT(*) AS pendientes FROM alertas_discrepancia WHERE estado = 'PENDIENTE'"),
            pool.query(sql, params)
        ]);

        const pendientes = Number(conteoRow?.[0]?.pendientes ?? 0);

        return res.json({
            success: true,
            pendientes,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        console.error("Error al obtener alertas:", error.code || error.name);
        return res.status(500).json({
            success: false,
            message: "Error al obtener alertas de discrepancia"
        });
    }
}

/**
 * Resuelve una alerta de discrepancia (POST /api/alertas/:id/resolver)
 * registrando la decisión en historial_cambios.
 */
async function resolverAlerta(req, res) {
    const alertaId = Number(req.params.id);
    if (!Number.isInteger(alertaId) || alertaId <= 0) {
        return res.status(400).json({ success: false, message: "ID de alerta no válido" });
    }

    const accion = req.body?.accion ? String(req.body.accion).trim().toUpperCase() : "";
    if (!ACCIONES_RESOLUCION_VALIDAS.has(accion)) {
        return res.status(400).json({
            success: false,
            message: "Acción de resolución no válida"
        });
    }

    const observacionSupervisor = req.body?.observacion_supervisor
        ? String(req.body.observacion_supervisor).trim()
        : null;
    const usuarioId = req.usuario?.id || null;

    let connection;
    try {
        connection = await pool.getConnection();
        await connection.beginTransaction();

        const [rows] = await connection.execute(
            `SELECT a.*, t.medidor, t.resultado, t.cuadrilla_id, t.origen_cierre
             FROM alertas_discrepancia a
             JOIN trabajos t ON t.id = a.trabajo_id
             WHERE a.id = ?
             LIMIT 1 FOR UPDATE`,
            [alertaId]
        );

        if (rows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: "Alerta no encontrada" });
        }

        const alerta = rows[0];
        if (alerta.estado !== "PENDIENTE") {
            await connection.rollback();
            return res.status(409).json({ success: false, message: "La Alerta ya fue atendida" });
        }

        const esMedidor = ["MEDIDOR_DISCREPANTE", "MEDIDOR_NUEVO"].includes(alerta.tipo_alerta);
        if ((accion === "APROBAR_MEDIDOR" && !esMedidor) ||
            (esMedidor && !["APROBAR_MEDIDOR", "DESCARTAR"].includes(accion))) {
            await connection.rollback();
            return res.status(400).json({ success: false, message: "La acción no corresponde al tipo de Alerta" });
        }
        let nuevoEstado = "RESUELTA";
        let campo = "alerta";
        let valorAnterior = alerta.estado;
        let valorNuevo = accion;

        switch (accion) {
            case "APROBAR_MEDIDOR": {
                const nuevoMedidor = alerta.valor_terreno || null;
                await connection.execute(
                    "UPDATE trabajos SET medidor = ? WHERE id = ?",
                    [nuevoMedidor, alerta.trabajo_id]
                );
                campo = "medidor";
                valorAnterior = alerta.medidor;
                valorNuevo = nuevoMedidor;
                break;
            }
            case "DESCARTAR": {
                nuevoEstado = "DESCARTADA";
                campo = "alerta";
                valorAnterior = alerta.estado;
                valorNuevo = "DESCARTADA";
                break;
            }
            case "MANTENER_TERRENO": {
                campo = "origen_cierre";
                valorAnterior = alerta.valor_excel;
                valorNuevo = alerta.valor_terreno;
                break;
            }
            case "ACEPTAR_EXCEL": {
                if (alerta.tipo_alerta === "CONFLICTO_CUADRILLA") {
                    const nuevaCuadrillaId = alerta.valor_excel ? Number(alerta.valor_excel) : null;
                    await connection.execute(
                        "UPDATE trabajos SET cuadrilla_id = ?, origen_cierre = 'OFICINA' WHERE id = ?",
                        [nuevaCuadrillaId, alerta.trabajo_id]
                    );
                    campo = "cuadrilla_id";
                    valorAnterior = alerta.cuadrilla_id !== null ? String(alerta.cuadrilla_id) : null;
                    valorNuevo = nuevaCuadrillaId !== null ? String(nuevaCuadrillaId) : null;
                } else {
                    const nuevoResultado = alerta.valor_excel || alerta.resultado;
                    await connection.execute(
                        "UPDATE trabajos SET resultado = ?, origen_cierre = 'OFICINA' WHERE id = ?",
                        [nuevoResultado, alerta.trabajo_id]
                    );
                    campo = "resultado";
                    valorAnterior = alerta.resultado;
                    valorNuevo = nuevoResultado;
                }
                break;
            }
            case "REABRIR_TRABAJO": {
                await connection.execute(
                    "UPDATE trabajos SET resultado = 'PENDIENTE', origen_cierre = 'OFICINA' WHERE id = ?",
                    [alerta.trabajo_id]
                );
                campo = "resultado";
                valorAnterior = alerta.resultado;
                valorNuevo = "PENDIENTE";
                break;
            }
        }

        await connection.execute(
            `UPDATE alertas_discrepancia
             SET estado = ?, resolucion = ?, observacion_supervisor = ?, resuelto_por_usuario_id = ?, resuelto_en = NOW()
             WHERE id = ?`,
            [nuevoEstado, accion, observacionSupervisor, usuarioId, alertaId]
        );

        await connection.execute(
            `INSERT INTO historial_cambios
                (trabajo_id, alerta_id, usuario_id, accion, campo, valor_anterior, valor_nuevo, observacion)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                alerta.trabajo_id,
                alertaId,
                usuarioId,
                accion,
                campo,
                valorAnterior !== undefined && valorAnterior !== null ? String(valorAnterior) : null,
                valorNuevo !== undefined && valorNuevo !== null ? String(valorNuevo) : null,
                observacionSupervisor
            ]
        );

        await connection.commit();

        return res.json({
            success: true,
            alerta: {
                id: alertaId,
                estado: nuevoEstado,
                resolucion: accion,
                observacion_supervisor: observacionSupervisor
            }
        });
    } catch (error) {
        if (connection) {
            await connection.rollback().catch(() => {});
        }
        console.error("Error al resolver alerta", error.code);
        return res.status(500).json({
            success: false,
            message: "Error al resolver la alerta"
        });
    } finally {
        if (connection) {
            connection.release();
        }
    }
}

module.exports = {
    obtenerAlertas,
    resolverAlerta
};
