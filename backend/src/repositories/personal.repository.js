const pool = require("../config/database");

class PersonalRepository {
    constructor(dbPool = pool) {
        this.pool = dbPool;
    }

    // ==========================================
    // CUADRILLAS
    // ==========================================

    /**
     * Lista todas las cuadrillas con el conteo de trabajadores activos asignados
     * y los datos de su Jefe de Cuadrilla (Líder).
     */
    async listarCuadrillas() {
        const [rows] = await this.pool.query(`
            SELECT
                c.id,
                c.nombre,
                c.activa,
                c.created_at,
                c.lider_id,
                tr_lider.nombre AS lider_nombre,
                tr_lider.rut AS lider_rut,
                COUNT(t.id) AS total_trabajadores
            FROM cuadrillas c
            LEFT JOIN trabajadores tr_lider
                ON c.lider_id = tr_lider.id
            LEFT JOIN trabajadores t
                ON t.cuadrilla_id = c.id
                AND t.activo = TRUE
            GROUP BY
                c.id,
                c.nombre,
                c.activa,
                c.created_at,
                c.lider_id,
                tr_lider.nombre,
                tr_lider.rut
            ORDER BY c.nombre ASC
        `);
        return rows;
    }

    /**
     * Obtiene una cuadrilla por su ID con datos del líder.
     */
    async obtenerCuadrillaPorId(id) {
        const [rows] = await this.pool.query(`
            SELECT
                c.id,
                c.nombre,
                c.activa,
                c.created_at,
                c.lider_id,
                tr_lider.nombre AS lider_nombre,
                tr_lider.rut AS lider_rut,
                COUNT(t.id) AS total_trabajadores
            FROM cuadrillas c
            LEFT JOIN trabajadores tr_lider ON c.lider_id = tr_lider.id
            LEFT JOIN trabajadores t ON t.cuadrilla_id = c.id AND t.activo = TRUE
            WHERE c.id = ?
            GROUP BY c.id, c.nombre, c.activa, c.created_at, c.lider_id, tr_lider.nombre, tr_lider.rut
        `, [id]);
        return rows[0] || null;
    }

    /**
     * Crea una nueva cuadrilla validando que no exista duplicado por nombre.
     */
    async crearCuadrilla({ nombre, lider_id }) {
        if (!nombre || !String(nombre).trim()) {
            const err = new Error("El nombre de la cuadrilla es obligatorio");
            err.status = 400;
            throw err;
        }

        const nombreLimpio = String(nombre).trim();

        const [existentes] = await this.pool.query(
            "SELECT id FROM cuadrillas WHERE nombre = ?",
            [nombreLimpio]
        );

        if (existentes.length > 0) {
            const err = new Error("Ya existe una cuadrilla con ese nombre");
            err.status = 409;
            throw err;
        }

        let liderId = null;
        if (lider_id) {
            const lId = Number(lider_id);
            if (Number.isInteger(lId) && lId > 0) {
                liderId = lId;
            }
        }

        const [result] = await this.pool.query(
            "INSERT INTO cuadrillas (nombre, activa, lider_id) VALUES (?, TRUE, ?)",
            [nombreLimpio, liderId]
        );

        return this.obtenerCuadrillaPorId(result.insertId);
    }

    /**
     * Actualiza una cuadrilla (nombre, lider_id, activa).
     */
    async actualizarCuadrilla(id, { nombre, lider_id, activa }) {
        const cuadrillaId = Number(id);
        if (!Number.isInteger(cuadrillaId) || cuadrillaId <= 0) {
            const err = new Error("ID de cuadrilla no válido");
            err.status = 400;
            throw err;
        }

        const existente = await this.obtenerCuadrillaPorId(cuadrillaId);
        if (!existente) {
            const err = new Error("Cuadrilla no encontrada");
            err.status = 404;
            throw err;
        }

        const updates = [];
        const params = [];

        if (nombre !== undefined) {
            const nombreLimpio = String(nombre).trim();
            if (!nombreLimpio) {
                const err = new Error("El nombre de la cuadrilla no puede estar vacío");
                err.status = 400;
                throw err;
            }
            updates.push("nombre = ?");
            params.push(nombreLimpio);
        }

        if (lider_id !== undefined) {
            if (lider_id === null || lider_id === "") {
                updates.push("lider_id = NULL");
            } else {
                const liderIdNum = Number(lider_id);
                if (!Number.isInteger(liderIdNum) || liderIdNum <= 0) {
                    const err = new Error("ID de líder no válido");
                    err.status = 400;
                    throw err;
                }
                const [liderExiste] = await this.pool.query(
                    "SELECT id FROM trabajadores WHERE id = ?",
                    [liderIdNum]
                );
                if (liderExiste.length === 0) {
                    const err = new Error("El trabajador designado como líder no existe");
                    err.status = 404;
                    throw err;
                }
                updates.push("lider_id = ?");
                params.push(liderIdNum);
            }
        }

        if (activa !== undefined) {
            updates.push("activa = ?");
            params.push(Boolean(activa));
        }

        if (updates.length > 0) {
            params.push(cuadrillaId);
            await this.pool.query(
                `UPDATE cuadrillas SET ${updates.join(", ")} WHERE id = ?`,
                params
            );
        }

        return this.obtenerCuadrillaPorId(cuadrillaId);
    }

    /**
     * Asigna o remueve un trabajador de una cuadrilla.
     */
    async asignarTrabajadorCuadrilla(trabajadorId, cuadrillaId) {
        const tId = Number(trabajadorId);
        if (!Number.isInteger(tId) || tId <= 0) {
            const err = new Error("ID de trabajador no válido");
            err.status = 400;
            throw err;
        }

        const cId = cuadrillaId ? Number(cuadrillaId) : null;
        if (cId !== null) {
            const [cExiste] = await this.pool.query("SELECT id FROM cuadrillas WHERE id = ?", [cId]);
            if (cExiste.length === 0) {
                const err = new Error("La cuadrilla especificada no existe");
                err.status = 404;
                throw err;
            }
        }

        await this.pool.query(
            "UPDATE trabajadores SET cuadrilla_id = ? WHERE id = ?",
            [cId, tId]
        );

        return { success: true, trabajador_id: tId, cuadrilla_id: cId };
    }

    // ==========================================
    // TRABAJADORES
    // ==========================================

    /**
     * Lista todos los trabajadores incluyendo datos de su cuadrilla asociada.
     * Retorna 'codigo' y 'rut' para compatibilidad total de contratos.
     */
    async listarTrabajadores() {
        const [rows] = await this.pool.query(`
            SELECT
                t.id,
                t.rut,
                t.rut AS codigo,
                t.nombre,
                t.activo,
                t.cuadrilla_id,
                c.nombre AS cuadrilla
            FROM trabajadores t
            LEFT JOIN cuadrillas c
                ON c.id = t.cuadrilla_id
            ORDER BY t.nombre ASC
        `);
        return rows;
    }

    /**
     * Registra un nuevo trabajador validando existencia y estado de la cuadrilla.
     */
    async crearTrabajador({ codigo, rut, nombre, cuadrilla_id }) {
        if (!nombre || !String(nombre).trim()) {
            const err = new Error("El nombre es obligatorio");
            err.status = 400;
            throw err;
        }

        const nombreLimpio = String(nombre).trim();
        const ident = (rut || codigo || "").trim() || null;

        if (ident) {
            const [existentes] = await this.pool.query(
                "SELECT id FROM trabajadores WHERE rut = ?",
                [ident]
            );

            if (existentes.length > 0) {
                const err = new Error("Ese código / RUT ya está registrado");
                err.status = 409;
                throw err;
            }
        }

        let cuadrillaId = cuadrilla_id ?? null;
        if (cuadrillaId !== null) {
            cuadrillaId = Number(cuadrillaId);
            if (!Number.isInteger(cuadrillaId) || cuadrillaId <= 0) {
                const err = new Error("El ID de cuadrilla no es válido");
                err.status = 400;
                throw err;
            }

            const [cuadrillas] = await this.pool.query(
                "SELECT id FROM cuadrillas WHERE id = ? AND activa = TRUE",
                [cuadrillaId]
            );

            if (cuadrillas.length === 0) {
                const err = new Error("La cuadrilla no existe o está inactiva");
                err.status = 400;
                throw err;
            }
        }

        const [result] = await this.pool.query(
            "INSERT INTO trabajadores (rut, nombre, cuadrilla_id) VALUES (?, ?, ?)",
            [ident, nombreLimpio, cuadrillaId]
        );

        return {
            id: result.insertId,
            codigo: ident,
            rut: ident,
            nombre: nombreLimpio,
            cuadrilla_id: cuadrillaId
        };
    }
}

module.exports = new PersonalRepository();
module.exports.PersonalRepository = PersonalRepository;
