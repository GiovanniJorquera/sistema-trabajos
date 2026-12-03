
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { setTimeout: esperar } = require("node:timers/promises");
const XLSX = require("xlsx");
const jwt = require("jsonwebtoken");
const { ubicaciones, leerConfig } = require("./demo-capstone");

async function hasta(fn, descripcion) {
    for (let i = 0; i < 90; i++) {
        const resultado = await fn();
        if (resultado) return resultado;
        await esperar(125);
    }
    throw new Error("Tiempo agotado: " + descripcion);
}

async function main() {
    const [perfil, paso] = process.argv.slice(2);
    assert.match(perfil, /^ensayo(?:-[a-z0-9]+)?$/, "La prueba mutante usa un perfil de ensayo.");
    assert.ok(["oficina", "revision"].includes(paso));
    const loc = ubicaciones(perfil);
    const config = await leerConfig(loc);
    const url = "http://127.0.0.1:" + config.appPort;
    const identidad = await fetch(url + "/__capstone").then(r => r.json());
    assert.deepEqual(identidad, { entorno: config.entorno, mysql: config.dbPort });
    const fotos = path.join(loc.output, "capturas");
    const descargas = path.join(loc.output, "exportacion-" + randomUUID().slice(0, 8));
    await fs.mkdir(fotos, { recursive: true });
    await fs.mkdir(descargas, { recursive: true });

    const perfilEdge = path.join(loc.dir, "edge-" + randomUUID().slice(0, 8));
    const edge = process.env.CAPSTONE_EDGE || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
    await fs.access(edge);
    const proceso = spawn(edge, [
        "--headless=new", "--disable-gpu", "--disable-background-networking",
        "--disable-component-update", "--no-first-run", "--disable-sync", "--disable-extensions",
        "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost, EXCLUDE 127.0.0.1",
        "--remote-debugging-port=0", "--user-data-dir=" + perfilEdge, "about:blank"
    ], { windowsHide: true, stdio: "ignore" });
    let sesion;
    try {
        const punto = await hasta(async () => {
            try {
                const [puerto] = (await fs.readFile(path.join(perfilEdge, "DevToolsActivePort"), "utf8")).split(/\r?\n/);
                const paginas = await fetch("http://127.0.0.1:" + puerto + "/json").then(r => r.json());
                return paginas.find(t => t.type === "page")?.webSocketDebuggerUrl;
            } catch { return null; }
        }, "arranque de Edge");
        sesion = new WebSocket(punto);
        await new Promise((ok, fail) => {
            sesion.addEventListener("open", ok, { once: true });
            sesion.addEventListener("error", fail, { once: true });
        });
        const activos = new Map();
        let id = 0;
        sesion.addEventListener("message", ev => {
            const msg = JSON.parse(ev.data);
            if (activos.has(msg.id)) {
                const { ok, fail, timer } = activos.get(msg.id);
                activos.delete(msg.id);
                clearTimeout(timer);
                if (msg.error) fail(new Error(msg.error.message));
                else ok(msg.result);
            }
        });
        function cmd(method, params = {}) {
            return new Promise((ok, fail) => {
                const actual = ++id;
                const timer = setTimeout(() => { activos.delete(actual); fail(new Error("CDP sin respuesta: " + method)); }, 8000);
                activos.set(actual, { ok, fail, timer });
                sesion.send(JSON.stringify({ id: actual, method, params }));
            });
        }
        async function evaluar(expresion) {
            const datos = await cmd("Runtime.evaluate", { expression: expresion, returnByValue: true });
            if (datos.exceptionDetails) throw new Error("Falló la interacción con el DOM: " + datos.exceptionDetails.text);
            return datos.result.value;
        }
        const literal = JSON.stringify;
        const existe = selector => evaluar("!!document.querySelector(" + literal(selector) + ")");
        const texto = (frase, dentro = "body") => hasta(() => evaluar(
            "document.querySelector(" + literal(dentro) + ")?.innerText?.toLocaleLowerCase().includes(" + literal(frase.toLocaleLowerCase()) + ")"), frase);
        async function abrir(ruta, selector) {
            await cmd("Page.navigate", { url: url + ruta });
            await hasta(() => existe(selector), ruta);
        }
        async function escribir(selector, valor, evento = "input") {
            await hasta(() => existe(selector), selector);
            if (evento === "input") {
                await evaluar("(()=>{const el=document.querySelector(" + literal(selector) + ");el.focus();el.select()})()");
                await cmd("Input.insertText", { text: valor });
                return;
            }
            await evaluar("(()=>{const el=document.querySelector(" + literal(selector) + ");el.value=" + literal(valor) +
                ";el.dispatchEvent(new Event(" + literal(evento) + ",{bubbles:true}));})()");
        }
        async function click(frase, contenedor = "body", etiqueta = "button") {
            await hasta(() => evaluar("(()=>{const el=Array.from(document.querySelectorAll(" +
                literal(contenedor + " " + etiqueta) + ")).find(x=>!x.disabled&&x.textContent.trim().toLocaleLowerCase().includes(" +
                literal(frase.toLocaleLowerCase()) + "));if(!el)return false;el.click();return true})()"), frase);
        }
        async function captura(nombre) {
            const png = await cmd("Page.captureScreenshot", { format: "png" });
            await fs.writeFile(path.join(fotos, nombre + ".png"), Buffer.from(png.data, "base64"));
            console.log(nombre + ".png");
        }
        async function login(usuario, capturar = false) {
            await abrir("/login", 'input[name="nombre_usuario"]');
            if (capturar) await captura("01-login");
            await escribir('input[name="nombre_usuario"]', usuario);
            await escribir('input[name="password"]', config.cuentas[usuario]);
            await hasta(() => evaluar("!document.querySelector('form button').disabled"), "credenciales capturadas por el formulario");
            await click("Ingresar");
            await hasta(() => evaluar("location.pathname==='/trabajos'"), "login de " + usuario);
            await texto("Conectado", ".live-sync-pill");
        }
        async function adjuntar() {
            const { root } = await cmd("DOM.getDocument");
            const { nodeId } = await cmd("DOM.querySelector", { nodeId: root.nodeId, selector: "#archivo" });
            await cmd("DOM.setFileInputFiles", { nodeId, files: [path.join(loc.output, "lecturas-ditecsa-demo.xlsx")] });
        }
        async function buscar(valor) {
            await escribir("#busquedaTrabajos", valor);
            await evaluar("document.querySelector('#busquedaTrabajos').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}))");
        }
        async function revisar(estado) {
            await click("Alertas pendientes", "nav.tabs");
            if (estado !== "PENDIENTE") {
                await click("Filtros", ".filtros-adicionales", "summary");
                await escribir("#estadoAlerta", estado, "change");
            }
            await texto("D-LECT-ENSAYO", ".table-panel");
            await hasta(() => evaluar("(()=>{const fila=[...document.querySelectorAll('.table-panel tbody tr')].find(x=>x.innerText.includes('D-LECT-ENSAYO'));if(!fila)return false;fila.querySelector('button').click();return true})()"), "abrir Alerta de ensayo");
        }

        await cmd("Page.enable");
        await cmd("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1050, deviceScaleFactor: 1, mobile: false });
        await cmd("Page.setDownloadBehavior", { behavior: "allow", downloadPath: descargas });
        await login("demo.admin", paso === "oficina");

        if (paso === "oficina") {
            await texto("D-CORTE-01");
            await captura("02-trabajos");
            await click("Importar Planilla", "nav.sidebar-nav-list", "a");
            await texto("Importar planillas");
            await escribir("#tipo", "LECTURA", "change");
            await adjuntar();
            await texto("lecturas-ditecsa-demo.xlsx");
            await captura("03-importacion");
            await click("Validar sin guardar");
            await texto("Validación completada");
            await texto("2 válidos y 1 rechazados");
            await captura("04-validacion-excel");
            await click("Importar trabajos");
            await texto("Importación parcial");
            await captura("05-importacion-parcial");
            await click("Trabajos en Terreno", "nav.sidebar-nav-list", "a");
            await buscar("CC-7001");
            await texto("D-LECT-DESPACHO", "tbody");
            await buscar("D-LECT-DESPACHO");
            await texto("CC-7001", "tbody");
            await hasta(() => evaluar("(()=>{const fila=[...document.querySelectorAll('tbody tr')].find(x=>x.innerText.includes('D-LECT-DESPACHO'));if(!fila)return false;fila.querySelector('.btn-row-chevron').click();return true})()"), "inspector de Trabajo");
            await hasta(() => evaluar("(()=>{const el=document.querySelector('#destino');const op=el&&Array.from(el.options).find(x=>x.text.includes('Norte Demo'));if(!op)return false;el.value=op.value;el.dispatchEvent(new Event('change',{bubbles:true}));return true})()"), "destino Norte Demo");
            await click("Guardar asignación");
            await texto("1 Trabajo actualizado.");
            await captura("06-despacho");
            await abrir("/usuarios", "app-usuarios");
            await texto("demo.terreno2");
            await captura("07-usuarios");
            await abrir("/cuadrillas", "app-cuadrillas");
            await texto("Norte Demo");
            await captura("08-cuadrillas");
            return;
        }
        await revisar("PENDIENTE");
        await texto("M-TERRENO-DITECSA", ".review-panel");
        await texto("012340", ".review-panel");
        await hasta(() => evaluar("document.querySelector('.evidence-box img')?.naturalWidth > 0"), "Evidencia autenticada");
        await captura("09-alerta-y-evidencia");
        await escribir("#obsSupervisor", "Revisión del ensayo Capstone");
        await click("Aprobar actualización", ".review-actions");
        await texto("No hay alertas para mostrar", ".table-panel");
        await captura("10-alerta-resuelta");
        await click("Novedades (.xlsx)");
        await click("Resumen de Cierres (.xlsx)");
        for (const nombre of ["novedades-trabajos.xlsx", "resumen-cierres.xlsx"]) {
            const archivo = path.join(descargas, nombre);
            await hasta(() => fs.access(archivo).then(() => true, () => false), nombre);
            const libro = XLSX.read(await fs.readFile(archivo), { type: "buffer" });
            assert.ok(XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]]).length);
            console.log(nombre + " descargado desde el navegador y leído");
        }
        await captura("11-exportacion");
        await click("Cerrar sesión");
        await login("demo.oficina");
        await texto("Alertas pendientes", "h1");
        assert.equal(await existe("#busquedaTrabajos"), false);
        assert.equal(await existe('a[href="/importar"]'), false);
        await captura("12-oficina-alertas");
        const vencido = jwt.sign({ id: 1, rol: "ADMIN" }, config.jwt, { expiresIn: -1 });
        await evaluar("localStorage.setItem('token'," + literal(vencido) + ")");
        await cmd("Page.reload");
        await hasta(() => evaluar("location.pathname==='/login' && !localStorage.getItem('token')"), "sesión vencida vuelve a Login");
        console.log("Sesión vencida: navegador volvió a Login");
    } finally {
        sesion?.close();
        proceso.kill();
    }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
