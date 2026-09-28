const pool = require("../config/database");

/**
 * Registra un evento de auditoría en la base de datos.
 */
const registrarAuditoria = async (usuarioId, accion, entidad, entidadId = null, detalles = null, ip = null) => {
  try {
    await pool.query(
      `INSERT INTO auditoria_operaciones (usuario_id, accion, entidad, entidad_id, detalles, ip_origen)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        usuarioId || null,
        accion,
        entidad,
        entidadId ? String(entidadId) : null,
        detalles ? JSON.stringify(detalles) : null,
        ip || null
      ]
    );
  } catch (error) {
    console.error("Error al registrar auditoría:", error.message);
  }
};

module.exports = { registrarAuditoria };