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
    const archivo = await fs.promises.open(rutaCompleta, "wx");
    try {
        await archivo.writeFile(buffer);
        await archivo.sync();
    } catch (error) {
        await archivo.close().catch(() => {});
        await fs.promises.unlink(rutaCompleta).catch(() => {});
        throw error;
    }
    await archivo.close();

    return `${periodo}/${nombreArchivo}`;
}

function retirarFotoEvidencia(fotoUrl) {
    return fs.promises.unlink(path.join(getUploadsDir(), fotoUrl));
}

async function archivoEvidenciaLegible(fotoUrl) {
    if (typeof fotoUrl !== "string" || !/^\d{6}\/[a-zA-Z0-9._-]+$/.test(fotoUrl) || fotoUrl.includes("..")) return null;
    try {
        const raiz = getUploadsDir();
        const [realRaiz, archivo] = await Promise.all([
            fs.promises.realpath(raiz), fs.promises.realpath(path.resolve(raiz, fotoUrl))
        ]);
        if (!archivo.startsWith(realRaiz + path.sep)) return null;
        if (!(await fs.promises.stat(archivo)).isFile()) return null;
        await fs.promises.access(archivo, fs.constants.R_OK);
        return archivo;
    } catch {
        return null;
    }
}

module.exports = {
    archivoEvidenciaLegible,
    retirarFotoEvidencia,
    getUploadsDir,
    obtenerPeriodoYYYYMM,
    guardarFotoEvidencia
};
