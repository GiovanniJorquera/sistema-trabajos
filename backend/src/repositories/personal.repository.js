const pool = require("../config/database");

class PersonalRepository {
    constructor(dbPool = pool) {
        this.pool = dbPool;
    }

    // ==========================================
    // CUADRILLAS
    // ==========================================

    /**
     * Lista todas las cuadrillas con el conteo de trabajadores activos asignados.
     */
    async listarCuadrillas() {
        const [rows] = await this.pool.query(`
            SELECT
                c.id,
                c.nombre,
                c.activa,
                c.created_at,
                COUNT(t.id) AS total_trabajadores
            FROM cuadrillas c
            LEFT JOIN trabajadores t
                ON t.cuadrilla_id = c.id
                AND t.activo = TRUE
            GROUP BY
                c.id,
                c.nombre,
                c.activa,
                c.created_at
            ORDER BY c.nombre ASC
        `);
        return rows;
    }

    /**
     * Crea una nueva cuadrilla validando que no exista duplicado por nombre.
     */
    async crearCuadrilla({ nombre }) {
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

        const [result] = await this.pool.query(
            "INSERT INTO cuadrillas (nombre, activa) VALUES (?, TRUE)",
            [nombreLimpio]
        );

        return {
            id: result.insertId,
            nombre: nombreLimpio,
            activa: true
        };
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
