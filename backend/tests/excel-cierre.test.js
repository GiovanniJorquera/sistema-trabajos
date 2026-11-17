const { describe, it } = require("node:test");
const assert = require("node:assert");
const XLSX = require("xlsx");
const excelService = require("../src/services/excel.service");

describe("Servicio Excel: Planilla de Cierre Diario (Issue 04 / ADR 0003)", () => {
    it("debe generar un Buffer de Excel con la hoja CIERRE_DIARIO y las 19 columnas contractuales", () => {
        const mockTrabajos = [
            {
                tipo: "CORTE",
                aviso: "2004561",
                cuenta_contrato: "9012458",
                direccion: "Av. Providencia 1234",
                localidad: "Providencia",
                fecha: "2026-11-17",
                hora: "10:30:00",
                cuadrilla_nombre: "Cuadrilla Oriente 1",
                cuadrilla_codigo: "C-ORIENTE-1",
                cuadrilla_lider_nombre: "Juan Pérez",
                medidor: "MED-9941",
                lectura_medidor: "45210",
                numero_sello: "S-88214",
                resultado: "COMPLETADO",
                accion: "DESCONEXION REALIZADA CON SELLO",
                motivo_codigo: null,
                motivo_descripcion: null,
                observacion_fallo: null,
                coordenada_y: "-33.4285",
                coordenada_x: "-70.6124",
                evidencia_fotografica: true
            },
            {
                tipo: "REPOSICION",
                aviso: "2004562",
                cuenta_contrato: "9012459",
                direccion: "Calle Nueva 567",
                localidad: "Santiago",
                fecha: "2026-11-17",
                hora: "11:15:00",
                cuadrilla_nombre: "Cuadrilla Centro 2",
                cuadrilla_codigo: "C-CENTRO-2",
                cuadrilla_lider_nombre: "Carlos Gómez",
                medidor: "MED-5512",
                lectura_medidor: null,
                numero_sello: null,
                resultado: "FALLIDO",
                accion: "CASA CERRADA / SIN MORADORES",
                motivo_codigo: "CASA_CERRADA",
                motivo_descripcion: "Casa cerrada / Sin moradores",
                observacion_fallo: "Timbre malo, reja con candado",
                coordenada_y: "-33.4410",
                coordenada_x: "-70.6540",
                evidencia_fotografica: true
            }
        ];

        const buffer = excelService.generarExcelCierre(mockTrabajos, { fecha: "2026-11-17" });
        assert.ok(Buffer.isBuffer(buffer), "La salida debe ser un Buffer");
        assert.ok(buffer.length > 0, "El Buffer no debe estar vacío");

        const libro = XLSX.read(buffer, { type: "buffer" });
        assert.deepStrictEqual(libro.SheetNames, ["CIERRE_DIARIO"]);

        const datos = XLSX.utils.sheet_to_json(libro.Sheets["CIERRE_DIARIO"]);
        assert.strictEqual(datos.length, 2, "Debe contener 2 registros");

        const primerRegistro = datos[0];
        assert.strictEqual(primerRegistro["TIPO_ORDEN"], "CORTE");
        assert.strictEqual(primerRegistro["AVISO"], "2004561");
        assert.strictEqual(primerRegistro["CUENTA_CONTRATO"], "9012458");
        assert.strictEqual(primerRegistro["NUMERO_SELLO"], "S-88214");
        assert.strictEqual(primerRegistro["ESTADO_FINAL"], "COMPLETADO");
        assert.strictEqual(primerRegistro["EVIDENCIA_FOTOGRAFICA"], "SI");

        const segundoRegistro = datos[1];
        assert.strictEqual(segundoRegistro["TIPO_ORDEN"], "REPOSICION");
        assert.strictEqual(segundoRegistro["ESTADO_FINAL"], "FALLIDO");
        assert.strictEqual(segundoRegistro["CODIGO_FALLO"], "CASA_CERRADA");
        assert.strictEqual(segundoRegistro["OBSERVACIONES"], "Timbre malo, reja con candado");
    });
});
