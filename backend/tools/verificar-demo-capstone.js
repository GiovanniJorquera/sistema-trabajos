
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");
const { randomUUID } = require("node:crypto");
const XLSX = require("xlsx");
const jwt = require("jsonwebtoken");
const { ubicaciones, leerConfig, baseVerificada } = require("./demo-capstone");

async function apiDemo(perfil) {
    const loc = ubicaciones(perfil);
    const config = await leerConfig(loc);
    const origen = "http://127.0.0.1:" + config.appPort;
    const identidad = await fetch(origen + "/__capstone").then(r => r.json());
    assert.deepEqual(identidad, { entorno: config.entorno, mysql: config.dbPort });
    const { db } = await baseVerificada(loc, config);
    await db.changeUser({ database: config.entorno, password: config.dbPassword });

    function api(ruta, token, opciones = {}) {
        return fetch(origen + "/api" + ruta, {
            ...opciones, headers: { ...opciones.headers, ...(token && { Authorization: "Bearer " + token }) }
        });
    }
    async function json(ruta, token, opciones, esperado = 200) {
        const r = await api(ruta, token, opciones);
        const body = await r.json();
        assert.equal(r.status, esperado, ruta + ": " + (body.message || ""));
        return body;
    }
    function enviar(body, method = "POST") {
        return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
    }
    async function login(usuario) {
        const sesion = await json("/auth/login", null, enviar({ nombre_usuario: usuario, password: config.cuentas[usuario] }));
        return sesion.token;
    }
    return { loc, config, origen, db, api, json, enviar, login };
}

async function generarCierre(perfil, aviso, perderRespuesta = false) {
    const { loc, origen, db, api, login } = await apiDemo(perfil);
    try {
        const token = await login("demo.terreno");
        const [[trabajo]] = await db.execute("SELECT id FROM trabajos WHERE aviso = ?", [aviso]);
        const [[existente]] = await db.execute("SELECT client_event_id, foto_url FROM lecturas_ocr WHERE trabajo_id = ? ORDER BY id LIMIT 1", [trabajo.id]);
        if (existente && !perderRespuesta) return existente.foto_url;
        assert.ok(!existente, "La prueba de pérdida de respuesta requiere un Trabajo sin Cierre previo");
        const evento = randomUUID();
        const foto = await fs.readFile(path.join(loc.output, "medidor-sintetico.jpg"));
        const ruta = "/trabajos/" + trabajo.id + "/cierre";
        function formulario() {
            const datos = new FormData();
            datos.append("foto", new Blob([foto], { type: "image/jpeg" }), "medidor-sintetico.jpg");
            datos.append("payload", JSON.stringify({
                client_event_id: evento, cerrado_en: new Date().toISOString(), gps_lat: -33.45, gps_lng: -70.65,
                indice_consumo: "012345", indice_ocr_sugerido: "012340", corregido_por_trabajador: true,
                medidor_detectado: "M-TERRENO-DITECSA", accion: "LECTURA EFECTIVA", resultado: "COMPLETADO"
            }));
            return { method: "POST", body: datos };
        }
        if (perderRespuesta) {
            let resultado;
            let errorRelay;
            const relay = http.createServer(async (req, res) => {
                try {
                    const bloques = [];
                    for await (const bloque of req) bloques.push(bloque);
                    const respuesta = await fetch(origen + "/api" + ruta, {
                        method: "POST", body: Buffer.concat(bloques),
                        headers: { "Content-Type": req.headers["content-type"], Authorization: "Bearer " + token }
                    });
                    resultado = { estado: respuesta.status, recibo: await respuesta.json() };
                } catch (error) { errorRelay = error; }
                finally { res.destroy(); }
            });
            await new Promise(ok => relay.listen(0, "127.0.0.1", ok));
            try {
                await assert.rejects(fetch("http://127.0.0.1:" + relay.address().port, formulario()));
                if (errorRelay) throw errorRelay;
                assert.equal(resultado?.estado, 200, resultado?.recibo?.message);
                assert.equal(resultado.recibo.client_event_id, evento);
            } finally { await new Promise(ok => relay.close(ok)); }
        }
        const respuesta = await api(ruta, token, formulario());
        const recibo = await respuesta.json();
        assert.equal(respuesta.status, 200, recibo.message);
        assert.equal(recibo.client_event_id, evento);
        assert.equal(recibo.trabajo_id, trabajo.id);
        assert.equal(recibo.idempotente, perderRespuesta);
        const [[{ total }]] = await db.execute("SELECT COUNT(*) AS total FROM lecturas_ocr WHERE trabajo_id = ?", [trabajo.id]);
        assert.equal(total, 1);
        const jornada = recibo.foto_url.split("/")[0];
        const fotos = await fs.readdir(path.join(loc.uploads, jornada));
        assert.equal(fotos.filter(nombre => nombre.startsWith("trabajo-" + trabajo.id + "-")).length, 1);
        const evidencia = await api("/evidencias/" + recibo.foto_url, token);
        assert.equal(evidencia.status, 200);
        assert.deepEqual(Buffer.from(await evidencia.arrayBuffer()), foto);
        assert.equal((await api("/evidencias/" + recibo.foto_url, await login("demo.terreno2"))).status, 404);
        console.log("API Cierre, Evidencia autenticada y titular verificados", aviso,
            perderRespuesta ? "(respuesta perdida y reintento idempotente)" : "(entrada sintética)");
        return recibo.foto_url;
    } finally {
        await db.end();
    }
}

async function validar(perfil) {
    const d = await apiDemo(perfil);
    try {
        const admin = await d.login("demo.admin");
        const terreno = await d.login("demo.terreno");
        const otro = await d.login("demo.terreno2");
        const oficina = await d.login("demo.oficina");
        const contador = await d.login("demo.contador");
        const excel = await fs.readFile(path.join(d.loc.output, "lecturas-ditecsa-demo.xlsx"));
        const [[antes]] = await d.db.query("SELECT COUNT(*) AS total FROM trabajos");
        async function importar(accion) {
            const body = new FormData();
            body.append("tipo", "LECTURA");
            body.append("archivo", new Blob([excel]), "lecturas-ditecsa-demo.xlsx");
            return d.json("/importaciones/" + accion, admin, { method: "POST", body });
        }
        const validacion = await importar("validar");
        assert.equal(validacion.resumen.registros_validos, 2);
        assert.equal(validacion.resumen.registros_error, 1);
        const [[despues]] = await d.db.query("SELECT COUNT(*) AS total FROM trabajos");
        assert.equal(despues.total, antes.total);
        let trabajos = await d.json("/trabajos?busqueda=CC-7001", admin);
        if (!trabajos.total) {
            const resultado = await importar("preview");
            assert.equal(resultado.resumen.registros_validos, 2);
            assert.equal(resultado.resumen.registros_error, 1);
            trabajos = await d.json("/trabajos?busqueda=CC-7001", admin);
        }
        assert.equal(trabajos.data[0].aviso, "D-LECT-DESPACHO");
        const despacho = trabajos.data[0];
        if (!despacho.cuadrilla_id) await d.json("/trabajos/" + despacho.id + "/cuadrilla", admin, d.enviar({ cuadrilla_id: 1 }, "PUT"));
        const combinado = await d.json("/trabajos?busqueda=D-LECT-DESPACHO&tipo=LECTURA&resultado=PENDIENTE&cuadrilla=Norte%20Demo&fecha_desde=" + despacho.fecha + "&fecha_hasta=" + despacho.fecha, contador);
        assert.equal(combinado.total, 1);
        assert.equal((await d.json("/trabajos?busqueda=D-LECT-DESPACHO", terreno)).data[0].es_mi_ruta, true);
        assert.equal((await d.json("/trabajos?busqueda=D-LECT-APOYO", terreno)).data[0].es_mi_ruta, false);
        assert.equal((await d.json("/trabajos?busqueda=D-LECT-DESPACHO", otro)).total, 0);
        assert.equal((await d.api("/trabajos", oficina)).status, 403);
        assert.equal((await d.api("/alertas", oficina)).status, 200);
        assert.equal((await d.api("/usuarios", oficina)).status, 403);
        assert.equal((await d.api("/cuadrillas", terreno)).status, 403);
        const [[cuentaDos]] = await d.db.execute("SELECT id FROM usuarios WHERE nombre_usuario = ?", ["demo.terreno2"]);
        const rutaEstado = "/usuarios/" + cuentaDos.id + "/estado";
        await d.json(rutaEstado, admin, d.enviar({ activo: false }, "PATCH"));
        try { assert.equal((await d.api("/trabajos", otro)).status, 401); }
        finally { await d.json(rutaEstado, admin, d.enviar({ activo: true }, "PATCH")); }
        assert.equal((await d.api("/trabajos", otro)).status, 401);
        const expirado = jwt.sign({ id: cuentaDos.id, rol: "TRABAJADOR" }, d.config.jwt, { expiresIn: -1 });
        assert.equal((await d.api("/trabajos", expirado)).status, 401);
        const [[asignaciones]] = await d.db.execute("SELECT COUNT(*) AS total FROM historial_cambios WHERE trabajo_id = ? AND accion = 'ASIGNAR_CUADRILLA'", [despacho.id]);
        assert.equal(asignaciones.total, 1);
        console.log("API y MySQL: importación 2/1, validación sin escrituras, filtros, despacho, alcance, roles y revocación OK");
    } finally { await d.db.end(); }
    await generarCierre(perfil, "D-LECT-ENSAYO", true);
}

async function verificarRevision(perfil) {
    const d = await apiDemo(perfil);
    try {
        const admin = await d.login("demo.admin");
        const [[alerta]] = await d.db.query("SELECT a.id, a.estado, t.medidor, lo.indice_consumo, lo.indice_ocr_sugerido FROM alertas_discrepancia a JOIN trabajos t ON t.id=a.trabajo_id JOIN lecturas_ocr lo ON lo.id=a.lectura_ocr_id WHERE t.aviso='D-LECT-ENSAYO' ORDER BY a.id LIMIT 1");
        assert.equal(alerta.estado, "RESUELTA");
        assert.equal(alerta.medidor, "M-TERRENO-DITECSA");
        assert.equal(alerta.indice_consumo, "012345");
        assert.equal(alerta.indice_ocr_sugerido, "012340");
        const [[historial]] = await d.db.execute("SELECT COUNT(*) AS total FROM historial_cambios WHERE alerta_id=?", [alerta.id]);
        assert.equal(historial.total, 1);
        for (const [ruta, nombre] of [["/trabajos/exportar", "novedades-trabajos.xlsx"], ["/trabajos/exportar-resumen", "resumen-cierres.xlsx"]]) {
            const r = await d.api(ruta, admin);
            assert.equal(r.status, 200);
            const bytes = Buffer.from(await r.arrayBuffer());
            const libro = XLSX.read(bytes, { type: "buffer" });
            const registros = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]]);
            assert.ok(registros.length);
            await fs.writeFile(path.join(d.loc.output, "api-" + nombre), bytes);
            console.log(nombre, registros.length, "filas XLSX abiertas correctamente");
        }
        console.log("Auditoría MySQL: resolución, actualización de medidor e historial verificados");
    } finally { await d.db.end(); }
}

async function main() {
    const [perfil, paso] = process.argv.slice(2);
    if (paso === "respaldo") return generarCierre(perfil, "D-LECT-RESPALDO");
    assert.match(perfil, /^ensayo(?:-[a-z0-9]+)?$/, "Las verificaciones mutantes se reservan a un perfil de ensayo");
    if (paso === "terreno") return validar(perfil);
    if (paso === "revision") return verificarRevision(perfil);
    throw new Error("Usa ensayo terreno, ensayo revision o presentacion respaldo");
}

if (require.main === module) main().catch(e => { console.error(e.message); process.exitCode = 1; });
