const trabajoRepository = require("../repositories/trabajo.repository");

const ROLES_ADMINISTRATIVOS = new Set(["ADMIN", "OFICINA"]);
const RESULTADOS_VALIDOS = new Set(["COMPLETADO", "FALLIDO"]);

function crearError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function validarIdOpcional(value, field) {
    if (value === null || value === undefined) {
        return null;
    }

    const id = Number(value);
    if (!Number.isSafeInteger(id) || id <= 0) {
        throw crearError(400, `${field} debe ser un entero positivo o null`);
    }
    return id;
}

function validarTextoOpcional(value, field, maxLength) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value !== "string") {
        throw crearError(400, `${field} debe ser texto o null`);
    }

    const normalized = value.trim();
    if (normalized.length > maxLength) {
        throw crearError(400, `${field} no puede superar ${maxLength} caracteres`);
    }
    return normalized || null;
}

function validarCoordenada(value, field, min, max) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
        throw crearError(400, `${field} debe ser un número entre ${min} y ${max}, o null`);
    }
    return value;
}

function validarFecha(value) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        throw crearError(400, "fecha_ejecucion debe usar el formato YYYY-MM-DD");
    }

    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        throw crearError(400, "fecha_ejecucion no es una fecha válida");
    }
    return value;
}

function validarHora(value) {
    if (value === null || value === undefined) {
        return value;
    }
    if (typeof value !== "string") {
        throw crearError(400, "hora_ejecucion debe ser texto o null");
    }

    const match = value.match(/^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/);
    if (!match) {
        throw crearError(400, "hora_ejecucion debe usar el formato HH:mm o HH:mm:ss");
    }
    return `${match[1]}:${match[2]}:${match[3] || "00"}`;
}

class TrabajoSyncService {
    constructor(repository = trabajoRepository) {
        this.repository = repository;
    }

    async listarMotivosFallo(ambito) {
        let ambitoNormalizado;
        if (ambito !== undefined && ambito !== "") {
            ambitoNormalizado = String(ambito).trim().toUpperCase();
            if (!["CORTE", "REPOSICION"].includes(ambitoNormalizado)) {
                throw crearError(400, "ambito debe ser CORTE o REPOSICION");
            }
        }

        return this.repository.listarMotivosFallo(ambitoNormalizado);
    }

    async listarMisAsignaciones(usuario, incluirEjecutadosParam) {
        const trabajadorId = validarIdOpcional(usuario?.trabajador_id, "trabajador_id");
        const cuadrillaId = validarIdOpcional(usuario?.cuadrilla_id, "cuadrilla_id");

        if (usuario?.rol === "TRABAJADOR" && !trabajadorId && !cuadrillaId) {
            throw crearError(403, "La cuenta no tiene un trabajador ni una cuadrilla asociados");
        }

        let incluirEjecutados = false;
        if (incluirEjecutadosParam !== undefined) {
            const valor = String(incluirEjecutadosParam).trim().toLowerCase();
            if (valor !== "true" && valor !== "false") {
                throw crearError(400, "incluir_ejecutados debe ser true o false");
            }
            incluirEjecutados = valor === "true";
        }

        return this.repository.listarMisAsignaciones({
            trabajadorId,
            cuadrillaId,
            incluirEjecutados
        });
    }

    async sincronizarBatch(usuario, resultados, ipOrigen = null) {
        if (!Array.isArray(resultados) || resultados.length === 0) {
            throw crearError(400, "resultados debe ser un arreglo no vacío");
        }
        const usuarioId = Number(usuario?.id);
        if (!Number.isSafeInteger(usuarioId) || usuarioId <= 0) {
            throw crearError(403, "El token no contiene un ID de usuario válido");
        }

        const esAdministrativo = ROLES_ADMINISTRATIVOS.has(usuario?.rol);
        const trabajadorId = validarIdOpcional(usuario?.trabajador_id, "trabajador_id");
        const cuadrillaId = validarIdOpcional(usuario?.cuadrilla_id, "cuadrilla_id");
        if (!esAdministrativo && !trabajadorId && !cuadrillaId) {
            throw crearError(403, "La cuenta no tiene un trabajador ni una cuadrilla asociados");
        }

        const ids = new Set();
        const normalizados = resultados.map((item, index) => {
            if (!item || typeof item !== "object" || Array.isArray(item)) {
                throw crearError(400, `resultados[${index}] debe ser un objeto`);
            }

            const trabajoId = Number(item.trabajo_id);
            if (!Number.isSafeInteger(trabajoId) || trabajoId <= 0) {
                throw crearError(400, `resultados[${index}].trabajo_id debe ser un entero positivo`);
            }
            if (ids.has(trabajoId)) {
                throw crearError(400, `El trabajo ${trabajoId} está repetido en el lote`);
            }
            ids.add(trabajoId);

            const resultado = typeof item.resultado === "string"
                ? item.resultado.trim().toUpperCase()
                : "";
            if (!RESULTADOS_VALIDOS.has(resultado)) {
                throw crearError(400, `resultados[${index}].resultado debe ser COMPLETADO o FALLIDO`);
            }

            const motivoFalloId = validarIdOpcional(item.motivo_fallo_id, `resultados[${index}].motivo_fallo_id`);
            if (resultado === "FALLIDO" && !motivoFalloId) {
                throw crearError(400, `resultados[${index}].motivo_fallo_id es obligatorio para FALLIDO`);
            }
            if (resultado === "COMPLETADO" && motivoFalloId) {
                throw crearError(400, `resultados[${index}].motivo_fallo_id debe ser null para COMPLETADO`);
            }

            if (item.evidencia_fotografica !== null &&
                item.evidencia_fotografica !== undefined &&
                typeof item.evidencia_fotografica !== "boolean") {
                throw crearError(400, `resultados[${index}].evidencia_fotografica debe ser boolean o null`);
            }

            const normalizedItem = {
                trabajo_id: trabajoId,
                resultado,
                motivo_fallo_id: motivoFalloId
            };
            const optionalFields = [
                ["lectura_medidor", value => validarTextoOpcional(value, `resultados[${index}].lectura_medidor`, 50)],
                ["numero_sello", value => validarTextoOpcional(value, `resultados[${index}].numero_sello`, 50)],
                ["observacion_fallo", value => validarTextoOpcional(value, `resultados[${index}].observacion_fallo`, 255)],
                ["coordenada_x", value => validarCoordenada(value, `resultados[${index}].coordenada_x`, -180, 180)],
                ["coordenada_y", value => validarCoordenada(value, `resultados[${index}].coordenada_y`, -90, 90)],
                ["fecha_ejecucion", validarFecha],
                ["hora_ejecucion", validarHora]
            ];

            for (const [field, validate] of optionalFields) {
                if (Object.prototype.hasOwnProperty.call(item, field)) {
                    normalizedItem[field] = validate(item[field]);
                }
            }

            if (item.evidencia_fotografica !== undefined && item.evidencia_fotografica !== null) {
                normalizedItem.evidencia_fotografica = item.evidencia_fotografica;
            }

            return normalizedItem;
        });

        return this.repository.sincronizarBatch({
            usuario: {
                id: usuarioId,
                rol: usuario.rol,
                trabajador_id: trabajadorId,
                cuadrilla_id: cuadrillaId
            },
            resultados: normalizados,
            ipOrigen
        });
    }
}

module.exports = new TrabajoSyncService();
module.exports.TrabajoSyncService = TrabajoSyncService;
