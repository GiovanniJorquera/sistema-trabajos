const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");

process.env.JWT_SECRET = randomUUID();
process.env.CORS_ORIGINS = "https://oficina.example.invalid";
process.env.TRUST_PROXY_HOPS = "0";
const pool = require("../src/config/database");
const app = require("../src/app");
let server;
let url;
const originalExecute = pool.execute;
const originalQuery = pool.query;
const cuenta = { id: 21, trabajador_id: 4, trabajador_activo: 1, cuadrilla_id: 7, rol: "TRABAJADOR", activo: 1, version_sesion: 0,
    nombre_usuario: "terreno", nombre_trabajador: "Equipo", password_hash: bcrypt.hashSync("fixture-local", 4) };

before(async () => {
    pool.execute = async (sql, args) => {
        if (sql.includes("WHERE u.nombre_usuario")) return [args[0] === cuenta.nombre_usuario ? [{ ...cuenta }] : []];
        if (sql.includes("WHERE u.id")) return [args[0] === cuenta.id ? [{ ...cuenta }] : []];
        throw new Error("SQL imprevisto");
    };
    pool.query = async (sql, args) => {
        assert.deepEqual(args.slice(0, 2), [4, 7]);
        return [[sql.includes("total_general") ? { total_general: 0 } : { total: 0 }]];
    };
    server = http.createServer(app);
    await new Promise(ok => server.listen(0, "127.0.0.1", ok));
    url = "http://127.0.0.1:" + server.address().port + "/api";
});

after(async () => {
    pool.execute = originalExecute;
    pool.query = originalQuery;
    await new Promise(ok => server.close(ok));
});

function login(body) {
    return fetch(url + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
}

function trabajos(token) {
    return fetch(url + "/trabajos", { headers: { Authorization: "Bearer " + token } });
}

test("login conserva el contrato y la autorización usa la Cuadrilla actual del Trabajador", async () => {
    const r = await login({ nombre_usuario: "terreno", password: "fixture-local" });
    assert.equal(r.status, 200);
    const payload = await r.json();
    assert.equal(payload.usuario.id, 21);
    assert.equal(payload.usuario.trabajador_id, 4);
    assert.equal(payload.usuario.cuadrilla_id, 7);
    assert.equal((await trabajos(payload.token)).status, 200);
    const tokenDesactualizado = jwt.sign({ id: 21, rol: "TRABAJADOR", trabajador_id: 99, cuadrilla_id: 51 }, process.env.JWT_SECRET, { expiresIn: "8h" });
    assert.equal((await trabajos(tokenDesactualizado)).status, 200);
    assert.equal((await fetch(url + "/trabajadores", { headers: { Authorization: "Bearer " + payload.token } })).status, 403);
});

test("JWT vencido, sin caducidad, desactivado o revocado es rechazado", async () => {
    const datos = { id: 21, rol: "TRABAJADOR" };
    assert.equal((await trabajos(jwt.sign(datos, process.env.JWT_SECRET, { expiresIn: -1 }))).status, 401);
    assert.equal((await trabajos(jwt.sign(datos, process.env.JWT_SECRET))).status, 401);
    const anterior = jwt.sign(datos, process.env.JWT_SECRET, { expiresIn: 600 });
    cuenta.activo = 0;
    try {
        assert.equal((await trabajos(anterior)).status, 401);
        const r = await login({ nombre_usuario: "terreno", password: "fixture-local" });
        assert.equal(r.status, 401);
        assert.equal((await r.json()).message, "Usuario o contraseña incorrectos");
    } finally { cuenta.activo = 1; }
    cuenta.version_sesion = 1;
    try { assert.equal((await trabajos(anterior)).status, 401); } finally { cuenta.version_sesion = 0; }
});

test("entrada inválida devuelve 400 y los intentos repetidos devuelven 429", async () => {
    assert.equal((await login({ nombre_usuario: {}, password: [] })).status, 400);
    for (let i = 0; i < 10; i++) {
        assert.equal((await login({ nombre_usuario: "repetido", password: "incorrecta" })).status, 401);
    }
    const r = await login({ nombre_usuario: "REPETIDO", password: "incorrecta" });
    assert.equal(r.status, 429);
    assert.ok(Number(r.headers.get("Retry-After")) > 0);
});

test("CORS limita orígenes y Express encapsula errores de JSON y de tamaño", async () => {
    const permitido = await fetch(url + "/health", { headers: { Origin: "https://oficina.example.invalid" } });
    assert.equal(permitido.headers.get("Access-Control-Allow-Origin"), "https://oficina.example.invalid");
    const ajeno = await fetch(url + "/health", { headers: { Origin: "https://ajeno.example.invalid" } });
    assert.equal(ajeno.headers.get("Access-Control-Allow-Origin"), null);
    for (const [body, status] of [["{", 400], [JSON.stringify({ campo: "a".repeat(1024 * 1024) }), 413]]) {
        const r = await fetch(url + "/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body });
        assert.equal(r.status, status);
        assert.equal((await r.json()).success, false);
    }
});
