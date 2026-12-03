const { inflateRawSync } = require("node:zlib");

const MiB = 1024 * 1024;
const MAX_ARCHIVO = 25 * MiB;
const MAX_XLS = 12 * MiB;
const MAX_ZIP_EXPANDIDO = 128 * MiB;
const MAX_ENTRADAS = 512;
const MAX_FILAS = 60000;
const MAX_COLUMNAS = 120;
const MAX_CELDAS = 4_000_000;
const FIRMA_XLS = Buffer.from("d0cf11e0a1b11ae1", "hex");

class PlanillaInvalida extends Error {}

function validarZip(datos) {
    // SheetJS usa el directorio central, pero toma el método y los tamaños del encabezado local.
    const fin = datos.lastIndexOf(Buffer.from("504b0506", "hex"));
    const invalido = () => new PlanillaInvalida("El archivo .xlsx no es un ZIP válido dentro de los límites permitidos");
    if (fin < 0 || fin + 22 > datos.length || fin + 22 + datos.readUInt16LE(fin + 20) !== datos.length ||
        datos.readUInt32LE(fin + 4) !== 0) throw invalido();
    const entradas = datos.readUInt16LE(fin + 10);
    const central = datos.readUInt32LE(fin + 16);
    if (entradas < 1 || entradas > MAX_ENTRADAS || datos.readUInt16LE(fin + 8) !== entradas ||
        central + datos.readUInt32LE(fin + 12) !== fin) throw invalido();

    let posicion = central;
    let expandido = 0;
    for (let entrada = 0; entrada < entradas; entrada++) {
        if (posicion + 46 > fin || datos.readUInt32LE(posicion) !== 0x02014b50) throw invalido();
        const flags = datos.readUInt16LE(posicion + 8);
        const metodo = datos.readUInt16LE(posicion + 10);
        const comprimido = datos.readUInt32LE(posicion + 20);
        const longitud = datos.readUInt32LE(posicion + 24);
        const nombre = datos.readUInt16LE(posicion + 28);
        const local = datos.readUInt32LE(posicion + 42);
        posicion += 46 + nombre + datos.readUInt16LE(posicion + 30) + datos.readUInt16LE(posicion + 32);
        expandido += longitud;
        if (posicion > fin || expandido > MAX_ZIP_EXPANDIDO || local + 30 > central ||
            datos.readUInt32LE(local) !== 0x04034b50 || datos.readUInt16LE(local + 6) !== flags ||
            datos.readUInt16LE(local + 8) !== metodo || flags & 0x2041 || ![0, 8].includes(metodo)) throw invalido();

        const inicio = local + 30 + datos.readUInt16LE(local + 26) + datos.readUInt16LE(local + 28);
        const limite = inicio + comprimido;
        if (limite > central) throw invalido();
        if (flags & 8) {
            if (metodo !== 8 || limite + 12 > central) throw invalido();
            const descriptor = datos.readUInt32LE(limite) === 0x08074b50 ? limite + 4 : limite;
            if (descriptor + 12 > central || datos.readUInt32LE(descriptor + 4) !== comprimido ||
                datos.readUInt32LE(descriptor + 8) !== longitud) throw invalido();
        } else if (datos.readUInt32LE(local + 18) !== comprimido || datos.readUInt32LE(local + 22) !== longitud) {
            throw invalido();
        }
        if (metodo === 0) {
            if (comprimido !== longitud) throw invalido();
        } else {
            try {
                const salida = inflateRawSync(datos.subarray(inicio, limite), { maxOutputLength: Math.max(1, longitud) });
                if (salida.length !== longitud) throw invalido();
            } catch {
                throw invalido();
            }
        }
    }
    if (posicion !== fin) throw invalido();
}

function validarContenedor(datos) {
    if (datos.length > MAX_ARCHIVO) throw new PlanillaInvalida("La planilla supera 25 MiB");
    if (datos.length >= 4 && datos.readUInt32LE(0) === 0x04034b50) return validarZip(datos);
    if (datos.subarray(0, FIRMA_XLS.length).equals(FIRMA_XLS) && datos.length <= MAX_XLS) return;
    throw new PlanillaInvalida("Usa una planilla .xlsx o un libro .xls de hasta 12 MiB");
}

module.exports = { PlanillaInvalida, validarContenedor, MAX_ARCHIVO, MAX_FILAS, MAX_COLUMNAS, MAX_CELDAS };
