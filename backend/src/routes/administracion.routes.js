const express = require("express");
const bcrypt = require("bcryptjs");
const pool = require("../config/database");
const { origenLiderCuadrilla } = require("../services/esquema-consulta.service");
const admin = require("../middleware/admin.middleware");
const { roles } = require("../middleware/permisos");
const { crearUsuario } = require("../services/usuarios.service");
const { registrarErrorInterno } = require("../middleware/errores-internos");
const router = express.Router();
const idValido = id => Number.isSafeInteger(id) && id > 0;

class ErrorAdministrativo extends Error {}

function exigir(condicion, status, message) {
    if (!condicion) throw Object.assign(new ErrorAdministrativo(message), { status });
}

function proteger(handler) {
    return async (req, res) => {
        try {
            await handler(req, res);
        } catch (error) {
            const esperado = error instanceof ErrorAdministrativo;
            const status = esperado ? error.status : error.code === "ER_DUP_ENTRY" ? 409 : 500;
            const message = esperado ? error.message : status === 409 ? "El registro ya existe" : "No se pudo completar la operación";
            if (status === 500) registrarErrorInterno(req, `administracion.${handler.name}`, error);
            res.status(status).json({ success: false, message });
        }
    };
}

async function transaccion(operacion) {
    const con = await pool.getConnection();
    try {
        await con.beginTransaction();
        const result = await operacion(con);
        await con.commit();
        return result;
    } catch (error) {
        await con.rollback().catch(() => {});
        throw error;
    } finally {
        con.release();
    }
}

router.get("/usuarios", admin, proteger(async function listarUsuarios(_req, res) {
    const [data] = await pool.query(`
        SELECT u.id, u.nombre_usuario, u.rol, u.activo, u.trabajador_id, u.created_at,
               t.nombre AS trabajador_nombre, c.nombre AS cuadrilla_nombre
        FROM usuarios u LEFT JOIN trabajadores t ON t.id = u.trabajador_id
        LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id ORDER BY u.nombre_usuario
    `);
    res.json({ success: true, total: data.length, data });
}));

async function bloquearCuentas(con, responsable, objetivo) {
    const [cuentas] = await con.query("SELECT id, rol, activo FROM usuarios WHERE id IN (?) ORDER BY id FOR UPDATE", [[responsable, objetivo]]);
    exigir(cuentas.some(cuenta => cuenta.id === responsable && cuenta.rol === "ADMIN" && cuenta.activo), 403, "Permiso de administración revocado");
    exigir(cuentas.some(cuenta => cuenta.id === objetivo), 404, "Usuario no encontrado");
}

async function guardarUsuario(req, res) {
    const id = req.params.id === undefined ? null : Number(req.params.id);
    exigir(id === null || idValido(id), 400, "Usuario no válido");
    const { nombre_usuario, password, rol, trabajador_id = null, activo = true } = req.body || {};
    const nombre = typeof nombre_usuario === "string" ? nombre_usuario.trim() : "";
    exigir(nombre.length && nombre.length <= 100 && roles.has(rol) && typeof activo === "boolean", 400, "Nombre, rol o estado no válidos");
    exigir(rol === "TRABAJADOR" ? idValido(trabajador_id) : trabajador_id === null, 400, "Vínculo de Trabajador no válido");
    const cambiarPassword = password !== undefined && password !== "";
    if (id === null || cambiarPassword) {
        exigir(typeof password === "string" && password.trim().length >= 8 && Buffer.byteLength(password) <= 72, 400, "Usa al menos 8 caracteres y hasta 72 bytes en la contraseña");
    }
    const hash = cambiarPassword ? await bcrypt.hash(password, 12) : null;
    if (id === null) exigir(hash, 400, "La contraseña es obligatoria");
    const usuarioId = await transaccion(async con => {
        if (trabajador_id !== null) {
            const [[trabajador]] = await con.execute("SELECT id FROM trabajadores WHERE id = ? AND activo = TRUE FOR UPDATE", [trabajador_id]);
            exigir(trabajador, 400, "Trabajador no disponible");
        }
        if (id === null) {
            return crearUsuario(con, { nombre, hash, rol, trabajadorId: trabajador_id, activo });
        }
        await bloquearCuentas(con, req.usuario.id, id);
        exigir(id !== req.usuario.id || (rol === "ADMIN" && activo), 409, "No puedes desactivar tu cuenta ni cambiar tu propio rol");
        await con.execute(
            "UPDATE usuarios SET version_sesion = version_sesion + 1, nombre_usuario = ?, rol = ?, trabajador_id = ?, activo = ?, password_hash = COALESCE(?, password_hash) WHERE id = ?",
            [nombre, rol, trabajador_id, activo, hash, id]
        );
        return id;
    });
    res.status(id === null ? 201 : 200).json({ success: true, data: { id: usuarioId, nombre_usuario: nombre, rol, trabajador_id, activo } });
}

router.post("/usuarios", admin, proteger(guardarUsuario));
router.put("/usuarios/:id", admin, proteger(guardarUsuario));
router.patch("/usuarios/:id/estado", admin, proteger(async function cambiarEstadoUsuario(req, res) {
    const id = Number(req.params.id);
    const activo = req.body?.activo;
    exigir(idValido(id) && typeof activo === "boolean", 400, "Usuario o estado no válido");
    exigir(id !== req.usuario.id || activo, 409, "No puedes desactivar tu propia cuenta");
    await transaccion(async con => {
        await bloquearCuentas(con, req.usuario.id, id);
        await con.execute("UPDATE usuarios SET version_sesion = version_sesion + IF(activo <=> ?, 0, 1), activo = ? WHERE id = ?", [activo, activo, id]);
    });
    res.json({ success: true });
}));

router.get("/administracion/cuadrillas", admin, proteger(async function listarCuadrillas(_req, res) {
    const lider = await origenLiderCuadrilla();
    const [data] = await pool.query(`
        SELECT c.id, c.nombre, c.activa, ${lider.id} AS lider_id, t.nombre AS lider_nombre
        FROM cuadrillas c ${lider.join}
        LEFT JOIN trabajadores t ON t.id = ${lider.id} ORDER BY c.nombre
    `);
    res.json({ success: true, data });
}));

router.put("/administracion/cuadrillas/:id", admin, proteger(async function editarCuadrilla(req, res) {
    const id = Number(req.params.id);
    const { nombre, lider_id, activa } = req.body || {};
    exigir(idValido(id) && typeof nombre === "string" && nombre.trim().length > 0
        && nombre.trim().length <= 100 && (lider_id === null || idValido(lider_id)) && typeof activa === "boolean", 400, "Datos de cuadrilla no válidos");
    const lider = await origenLiderCuadrilla();
    await transaccion(async con => {
        const [[cuadrilla]] = await con.execute("SELECT id FROM cuadrillas WHERE id = ? FOR UPDATE", [id]);
        exigir(cuadrilla, 404, "Cuadrilla no encontrada");
        const [[duplicado]] = await con.execute("SELECT id FROM cuadrillas WHERE nombre = ? AND id <> ?", [nombre.trim(), id]);
        exigir(!duplicado, 409, "El nombre ya está en uso");
        if (lider_id !== null) {
            const [[miembro]] = await con.execute("SELECT id FROM trabajadores WHERE id = ? AND cuadrilla_id = ? AND activo = TRUE FOR UPDATE", [lider_id, id]);
            exigir(miembro, 409, "El líder debe ser un Trabajador activo de la cuadrilla");
        }
        if (lider.legado) {
            if (lider_id !== null) {
                // La fila bloqueada del Trabajador serializa las designaciones para el mismo líder.
                const [[otraCuadrilla]] = await con.execute(
                    "SELECT id FROM cuadrillas WHERE lider_id = ? AND id <> ? LIMIT 1 FOR UPDATE", [lider_id, id]
                );
                exigir(!otraCuadrilla, 409, "El Trabajador ya lidera otra cuadrilla");
            }
            await con.execute("UPDATE cuadrillas SET nombre = ?, activa = ?, lider_id = ? WHERE id = ?", [nombre.trim(), activa, lider_id, id]);
            return;
        }
        await con.execute("UPDATE cuadrillas SET nombre = ?, activa = ? WHERE id = ?", [nombre.trim(), activa, id]);
        if (lider_id === null) {
            await con.execute("DELETE FROM cuadrilla_lideres WHERE cuadrilla_id = ?", [id]);
        } else {
            const [[actual]] = await con.execute("SELECT trabajador_id FROM cuadrilla_lideres WHERE cuadrilla_id = ?", [id]);
            if (actual) await con.execute("UPDATE cuadrilla_lideres SET trabajador_id = ? WHERE cuadrilla_id = ?", [lider_id, id]);
            else await con.execute("INSERT INTO cuadrilla_lideres (cuadrilla_id, trabajador_id) VALUES (?, ?)", [id, lider_id]);
        }
    });
    res.json({ success: true });
}));

router.put("/administracion/trabajadores/:id/cuadrilla", admin, proteger(async function moverTrabajador(req, res) {
    const id = Number(req.params.id);
    const destino = req.body?.cuadrilla_id;
    exigir(idValido(id) && (destino === null || idValido(destino)), 400, "Trabajador o cuadrilla no válidos");
    const origen = await origenLiderCuadrilla();
    await transaccion(async con => {
        if (destino !== null) {
            const [[cuadrilla]] = await con.execute("SELECT id FROM cuadrillas WHERE id = ? AND activa = TRUE FOR UPDATE", [destino]);
            exigir(cuadrilla, 404, "Cuadrilla activa no encontrada");
        }
        const [[actual]] = await con.execute("SELECT cuadrilla_id FROM trabajadores WHERE id = ? AND activo = TRUE FOR UPDATE", [id]);
        exigir(actual, 404, "Trabajador activo no encontrado");
        if (actual.cuadrilla_id === destino) return;
        const [[lider]] = await con.execute(origen.legado
            ? "SELECT id FROM cuadrillas WHERE lider_id = ? LIMIT 1 FOR UPDATE"
            : "SELECT trabajador_id FROM cuadrilla_lideres WHERE trabajador_id = ?", [id]);
        exigir(!lider, 409, "Retira el liderazgo antes de mover al Trabajador");
        await con.execute("UPDATE trabajadores SET cuadrilla_id = ? WHERE id = ?", [destino, id]);
    });
    res.json({ success: true });
}));

module.exports = router;
