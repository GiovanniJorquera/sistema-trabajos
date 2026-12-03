const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const XLSX = require("xlsx");

const { procesarExcel } = require("../src/services/excel.service");

function crearLibroBuffer(filas, nombreHoja = "Lecturas") {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(filas);
    XLSX.utils.book_append_sheet(wb, ws, nombreHoja);
    return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

describe("excel.service - LECTURA", () => {
    it("rechaza contenedores ZIP inconsistentes antes de procesar la hoja", () => {
        const archivo = crearLibroBuffer([{ "Id Servicio": "12", "Clave Lect.": "LECTURA EFECTIVA" }]);
        assert.throws(() => procesarExcel(archivo.subarray(0, archivo.length - 1)), /ZIP válido/);
        const central = archivo.indexOf(Buffer.from("504b0102", "hex"));
        const exagerado = Buffer.from(archivo);
        exagerado.writeUInt32LE(256 * 1024 * 1024, central + 24);
        assert.throws(() => procesarExcel(exagerado), /ZIP válido/);
    });
    it("mapea LECTURA EFECTIVA a COMPLETADO, preserva Clave Obs. sin alterar resultado y construye Aviso idServicio-YYYYMM", () => {
        const buffer = crearLibroBuffer([
            {
                "Cod Lector": "11111111-1",
                "Nombre Lector": "Juan Perez",
                "Id Servicio": "100200",
                "Medidor": "MED-999",
                "Direccion": "Av. Siempre Viva 123",
                "Localidad": "Santiago",
                "Fecha Lectura": "2026-11-15",
                "Hora Lectura": "09:30",
                "Clave Lect.": "LECTURA EFECTIVA",
                "Clave Obs.": "Medidor en reja exterior"
            }
        ]);

        const resultado = procesarExcel(buffer, "LECTURA");
        assert.equal(resultado.registros.length, 1);

        const reg = resultado.registros[0];
        assert.equal(reg.resultado, "COMPLETADO");
        assert.equal(reg.accion, "LECTURA EFECTIVA");
        assert.equal(reg.observacion, "Medidor en reja exterior");
        assert.equal(reg.aviso, "100200-202611");
        assert.equal(reg.cuenta_contrato, "100200");
    });

    it("mapea las causales de falla de LECTURA a FALLIDO y Clave Lect. desconocida a POR_REVISAR", () => {
        const buffer = crearLibroBuffer([
            { "Id Servicio": "1", "Fecha Lectura": "2026-11-01", "Clave Lect.": "CASA CERRADA", "Clave Obs.": "Sin moradores" },
            { "Id Servicio": "2", "Fecha Lectura": "2026-11-01", "Clave Lect.": "SIN ACCESO", "Clave Obs.": "" },
            { "Id Servicio": "3", "Fecha Lectura": "2026-11-01", "Clave Lect.": "MEDIDOR ILEGIBLE", "Clave Obs.": "" },
            { "Id Servicio": "4", "Fecha Lectura": "2026-11-01", "Clave Lect.": "SIN MEDIDOR", "Clave Obs.": "" },
            { "Id Servicio": "5", "Fecha Lectura": "2026-11-01", "Clave Lect.": "OBSTÁCULO / PELIGRO", "Clave Obs.": "Perro bravo" },
            { "Id Servicio": "6", "Fecha Lectura": "2026-11-01", "Clave Lect.": "CLAVE_DESCONOCIDA", "Clave Obs.": "Revisar" },
            { "Id Servicio": "7", "Fecha Lectura": "2026-11-01", "Clave Lect.": "", "Clave Obs.": "Pendiente en terreno" }
        ]);

        const resultado = procesarExcel(buffer, "LECTURA");
        assert.deepEqual(
            resultado.registros.map(r => r.resultado),
            ["FALLIDO", "FALLIDO", "FALLIDO", "FALLIDO", "FALLIDO", "POR_REVISAR", "PENDIENTE"]
        );
        assert.equal(resultado.registros[6].estado_plataforma, "ASIGNADO");
        assert.equal(resultado.registros[6].observacion, "Pendiente en terreno");
    });

    it("usa folio propio si existe en la planilla y separa periodos mensuales cuando no existe", () => {
        const bufferConFolio = crearLibroBuffer([
            { "Id Servicio": "100200", "Aviso": "AV-9001", "Fecha Lectura": "2026-11-15", "Clave Lect.": "LECTURA EFECTIVA" }
        ]);
        const resFolio = procesarExcel(bufferConFolio, "LECTURA");
        assert.equal(resFolio.registros[0].aviso, "AV-9001");

        const bufferMeses = crearLibroBuffer([
            { "Id Servicio": "100200", "Fecha Lectura": "15/10/2026", "Clave Lect.": "LECTURA EFECTIVA" },
            { "Id Servicio": "100200", "Fecha Lectura": "15/11/2026", "Clave Lect.": "LECTURA EFECTIVA" }
        ]);
        const resMeses = procesarExcel(bufferMeses, "LECTURA");
        assert.equal(resMeses.registros[0].aviso, "100200-202610");
        assert.equal(resMeses.registros[1].aviso, "100200-202611");
    });
});
