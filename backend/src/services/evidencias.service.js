const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function getUploadsDir() {
    const dir = process.env.UPLOADS_DIR || path.join(__dirname, "../../uploads");
    return path.resolve(dir);
}

function obtenerPeriodoYYYYMM(fecha) {
    const d = fecha instanceof Date && !Number.isNaN(fecha.getTime()) ? fecha : new Date();
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, "0");
    return `${year}${month}`;
}

/**
 * Persiste una fotografía JPEG de evidencia bajo UPLOADS_DIR/YYYYMM/
 * y retorna la ruta relativa POSIX (ej. "202611/trabajo-101-abc.jpg").
 */
async function guardarFotoEvidencia({ buffer, trabajoId, cerradoEnDate }) {
    const uploadsDir = getUploadsDir();
    const periodo = obtenerPeriodoYYYYMM(cerradoEnDate);
    const dirPeriodo = path.join(uploadsDir, periodo);

    await fs.promises.mkdir(dirPeriodo, { recursive: true });

    const nombreArchivo = `trabajo-${trabajoId}-${crypto.randomUUID()}.jpg`;
    const rutaCompleta = path.join(dirPeriodo, nombreArchivo);
    await fs.promises.writeFile(rutaCompleta, buffer);

    return `${periodo}/${nombreArchivo}`;
}

function retirarFotoEvidencia(fotoUrl) {
    return fs.promises.unlink(path.join(getUploadsDir(), fotoUrl));
}

module.exports = {
    retirarFotoEvidencia,
    getUploadsDir,
    obtenerPeriodoYYYYMM,
    guardarFotoEvidencia
};
