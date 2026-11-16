const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const jwt = require("jsonwebtoken");
require("dotenv").config();

const app = require("../src/app");
const pool = require("../src/config/database");

describe("Costura 1: API HTTP - Asignación de Cuadrillas a Trabajos", () => {
    let server;
    let baseUrl;
    let tokenAdmin;
    let tokenTrabajador;
    let trabajoPruebaId;
    let cuadrillaPruebaId;

    before(async () => {
        // 1. Iniciar servidor en puerto efímero (0)
        await new Promise((resolve) => {
            server = app.listen(0, "127.0.0.1", () => {
                const port = server.address().port;
                baseUrl = `http://127.0.0.1:${port}/api/trabajos`;
                resolve();
            });
        });

        // 2. Generar tokens JWT para diferentes roles
        const secret = process.env.JWT_SECRET || "secreto_test";
        tokenAdmin = jwt.sign({ id: 1, nombre_usuario: "admin_test", rol: "ADMIN" }, secret);
        tokenTrabajador = jwt.sign({ id: 2, nombre_usuario: "tecnico_test", rol: "TRABAJADOR", trabajador_id: 1 }, secret);

        // 3. Obtener un trabajo y una cuadrilla reales de prueba
        const [trabajos] = await pool.query("SELECT id FROM trabajos LIMIT 1");
        const [cuadrillas] = await pool.query("SELECT id FROM cuadrillas WHERE activa = 1 LIMIT 1");

        assert.ok(trabajos.length > 0, "Debe existir al menos un trabajo en la BD para testing");
        assert.ok(cuadrillas.length > 0, "Debe existir al menos una cuadrilla activa en la BD para testing");

        trabajoPruebaId = trabajos[0].id;
        cuadrillaPruebaId = cuadrillas[0].id;
    });

    after(async () => {
        if (server) {
            await new Promise((resolve) => server.close(resolve));
        }
        await pool.end();
    });

    // -------------------------------------------------------------
    // Slice 1: Validación de entrada para asignación individual
    // -------------------------------------------------------------
    test("PUT /api/trabajos/:id/cuadrilla debe rechazar con 400 Bad Request si cuadrilla_id no es un número válido o null", async () => {
        const response = await fetch(`${baseUrl}/${trabajoPruebaId}/cuadrilla`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenAdmin}`
            },
            body: JSON.stringify({ cuadrilla_id: "valor_no_numerico" })
        });

        const data = await response.json();

        assert.strictEqual(response.status, 400, "Debe responder con código HTTP 400");
        assert.strictEqual(data.success, false, "El payload debe indicar success: false");
        assert.match(data.message, /número entero válido/i, "El mensaje de error debe explicar el problema de validación");
    });

    test("PUT /api/trabajos/:id/cuadrilla debe rechazar con 401 Unauthorized si no hay token", async () => {
        const response = await fetch(`${baseUrl}/${trabajoPruebaId}/cuadrilla`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ cuadrilla_id: cuadrillaPruebaId })
        });

        assert.strictEqual(response.status, 401, "Petición sin token debe responder 401");
    });

    test("PUT /api/trabajos/:id/cuadrilla debe rechazar con 403 Forbidden a un TRABAJADOR", async () => {
        const response = await fetch(`${baseUrl}/${trabajoPruebaId}/cuadrilla`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenTrabajador}`
            },
            body: JSON.stringify({ cuadrilla_id: cuadrillaPruebaId })
        });

        assert.strictEqual(response.status, 403, "TRABAJADOR no debe tener permisos para asignar cuadrilla");
    });

    // -------------------------------------------------------------
    // Slice 3: Despacho Masivo (POST /api/trabajos/asignar-masivo)
    // -------------------------------------------------------------
    test("POST /api/trabajos/asignar-masivo debe rechazar con 400 Bad Request si trabajo_ids no es un arreglo no vacío", async () => {
        const response = await fetch(`${baseUrl}/asignar-masivo`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenAdmin}`
            },
            body: JSON.stringify({ trabajo_ids: [], cuadrilla_id: cuadrillaPruebaId })
        });

        const data = await response.json();
        assert.strictEqual(response.status, 400, "Debe rechazar lista vacía con 400");
        assert.strictEqual(data.success, false);
    });

    test("POST /api/trabajos/asignar-masivo debe rechazar con 400 Bad Request si cuadrilla_id es un valor no numérico inválido", async () => {
        const response = await fetch(`${baseUrl}/asignar-masivo`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenAdmin}`
            },
            body: JSON.stringify({ trabajo_ids: [trabajoPruebaId], cuadrilla_id: "invalido" })
        });

        const data = await response.json();
        assert.strictEqual(response.status, 400, "Debe rechazar cuadrilla_id no numérica con 400");
        assert.strictEqual(data.success, false);
        assert.match(data.message, /número entero válido/i);
    });

    // -------------------------------------------------------------
    // Slice 4: Happy paths (Asignación exitosa, Carga y Auditoría)
    // -------------------------------------------------------------
    test("GET /api/trabajos/cuadrillas-carga debe retornar listado de cuadrillas con métricas operativas", async () => {
        const response = await fetch(`${baseUrl}/cuadrillas-carga`, {
            headers: { "Authorization": `Bearer ${tokenAdmin}` }
        });

        const data = await response.json();
        assert.strictEqual(response.status, 200);
        assert.strictEqual(data.success, true);
        assert.ok(Array.isArray(data.data), "Debe devolver un arreglo de cuadrillas");
        assert.ok(data.data.length > 0, "Debe haber al menos 1 cuadrilla activa");

        const primera = data.data[0];
        assert.ok("id" in primera, "Debe incluir id");
        assert.ok("nombre" in primera, "Debe incluir nombre");
        assert.ok("lider_nombre" in primera, "Debe incluir lider_nombre (o null)");
        assert.ok("trabajos_pendientes" in primera, "Debe incluir trabajos_pendientes");
        assert.ok("total_trabajadores" in primera, "Debe incluir total_trabajadores");
    });

    test("PUT /api/trabajos/:id/cuadrilla debe asignar exitosamente la cuadrilla y devolver datos actualizados", async () => {
        const response = await fetch(`${baseUrl}/${trabajoPruebaId}/cuadrilla`, {
            method: "PUT",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenAdmin}`
            },
            body: JSON.stringify({ cuadrilla_id: cuadrillaPruebaId })
        });

        const data = await response.json();
        assert.strictEqual(response.status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.data.id, trabajoPruebaId);
        assert.strictEqual(data.data.cuadrilla_id, cuadrillaPruebaId);
        assert.ok(data.data.cuadrilla_nombre, "Debe retornar el nombre de la cuadrilla asignada");
    });

    test("POST /api/trabajos/asignar-masivo debe despachar lote de trabajos y registrar cambio", async () => {
        const response = await fetch(`${baseUrl}/asignar-masivo`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${tokenAdmin}`
            },
            body: JSON.stringify({
                trabajo_ids: [trabajoPruebaId],
                cuadrilla_id: cuadrillaPruebaId
            })
        });

        const data = await response.json();
        assert.strictEqual(response.status, 200);
        assert.strictEqual(data.success, true);
        assert.strictEqual(data.data.total_actualizados, 1);
        assert.strictEqual(data.data.cuadrilla_id, cuadrillaPruebaId);
    });
});
