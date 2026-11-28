const { describe, it } = require("node:test");
const assert = require("node:assert/strict");

const {
    COLUMNAS_TRABAJOS,
    SQL_LECTURAS_OCR,
    SQL_ALERTAS_DISCREPANCIA,
    SQL_HISTORIAL_CAMBIOS,
    migrarEsquemaOcr
} = require("../migrate-ocr-esquema");

describe("migrate-ocr-esquema", () => {
    it("define las columnas de trabajos y las tablas lecturas_ocr y alertas_discrepancia", () => {
        const nombresColumnas = COLUMNAS_TRABAJOS.map(([nombre]) => nombre);
        assert.deepEqual(nombresColumnas, [
            "origen_cierre",
            "cerrado_en",
            "numero_sello",
            "observacion"
        ]);

        assert.match(SQL_LECTURAS_OCR, /CREATE TABLE IF NOT EXISTS lecturas_ocr/);
        assert.match(SQL_LECTURAS_OCR, /client_event_id VARCHAR\(64\) NOT NULL UNIQUE/);

        assert.match(SQL_ALERTAS_DISCREPANCIA, /CREATE TABLE IF NOT EXISTS alertas_discrepancia/);
        assert.match(SQL_ALERTAS_DISCREPANCIA, /'MEDIDOR_DISCREPANTE'/);
        assert.match(SQL_ALERTAS_DISCREPANCIA, /'MEDIDOR_NUEVO'/);
        assert.match(SQL_ALERTAS_DISCREPANCIA, /'CONFLICTO_RESULTADO'/);
        assert.match(SQL_ALERTAS_DISCREPANCIA, /'CONFLICTO_CUADRILLA'/);

        assert.match(SQL_HISTORIAL_CAMBIOS, /CREATE TABLE IF NOT EXISTS historial_cambios/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /trabajo_id INT NOT NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /importacion_id INT NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /alerta_id INT NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /usuario_id INT NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /campo VARCHAR\(100\) NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /valor_anterior VARCHAR\(255\) NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /valor_nuevo VARCHAR\(255\) NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /observacion TEXT NULL/);
        assert.match(SQL_HISTORIAL_CAMBIOS, /FOREIGN KEY \(importacion_id\) REFERENCES importaciones\(id\)/);
    });

    it("agrega solo las columnas faltantes de forma idempotente", async () => {
        const ejecutadas = [];
        const fakeConn = {
            execute: async (sql, params) => {
                ejecutadas.push({ sql, params });
                // Simula que origen_cierre ya existe y las demás faltan
                return [params[0] === "origen_cierre" ? [{ Field: "origen_cierre" }] : []];
            },
            query: async (sql) => {
                ejecutadas.push({ sql });
            }
        };

        await migrarEsquemaOcr(fakeConn);

        const alters = ejecutadas.filter(e => e.sql.startsWith("ALTER TABLE trabajos ADD COLUMN"));
        assert.equal(alters.length, 3);
        assert.ok(alters.every(a => !a.sql.includes("origen_cierre")));
        assert.ok(ejecutadas.some(e => e.sql.includes("CREATE TABLE IF NOT EXISTS lecturas_ocr")));
        assert.ok(ejecutadas.some(e => e.sql.includes("CREATE TABLE IF NOT EXISTS alertas_discrepancia")));
        assert.ok(ejecutadas.some(e => e.sql.includes("CREATE TABLE IF NOT EXISTS historial_cambios")));
    });
});
