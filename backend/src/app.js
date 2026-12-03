const express = require("express");
const cors = require("cors");
const { identificarSolicitud, registrarErrorInterno } = require("./middleware/errores-internos");

const healthRoutes = require("./routes/health.routes");
const personalRoutes = require("./routes/personal.routes");
const importRoutes = require("./routes/import.routes");
const authRoutes = require("./routes/auth.routes");
const trabajoRoutes = require("./routes/trabajo.routes");
const evidenciaRoutes = require("./routes/evidencia.routes");
const alertasRoutes = require("./routes/alertas.routes");

const administracionRoutes = require("./routes/administracion.routes");

const app = express();
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isSafeInteger(proxyHops) || proxyHops < 0) throw new Error("TRUST_PROXY_HOPS inválido.");
app.set("trust proxy", proxyHops);

const origenesPermitidos = new Set((process.env.CORS_ORIGINS || "").split(",").map(origen => origen.trim()).filter(Boolean));
app.use(identificarSolicitud);
app.use(cors({
    origin: (origen, done) => done(null, Boolean(origen && origenesPermitidos.has(origen))),
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    exposedHeaders: ["X-Request-Id"]
}));
app.disable("x-powered-by");
if (process.env.DB_READ_ONLY === "true") {
    app.use((req, res, next) => {
        const permiteConsulta = ["GET", "HEAD", "OPTIONS"].includes(req.method);
        const login = req.method === "POST" && req.path === "/api/auth/login";
        if (permiteConsulta || login) return next();
        res.status(405).json({ success: false, message: "El entorno está habilitado para consulta. Las operaciones de escritura están suspendidas." });
    });
}
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ limit: "1mb", extended: false, parameterLimit: 5000 }));

app.use("/api/health", healthRoutes);
app.use("/api", personalRoutes);
app.use("/api/importaciones", importRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/trabajos", trabajoRoutes);
app.use("/api/evidencias", evidenciaRoutes);
app.use("/api/alertas", alertasRoutes);
app.use("/api", administracionRoutes);

app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error.code === "LIMIT_FILE_SIZE" || error.type === "entity.too.large" ? 413 :
        error.name === "MulterError" || error.type === "entity.parse.failed" ? 400 : 500;
    if (status === 500) registrarErrorInterno(req, "app", error);
    const message = { 400: "La solicitud no es válida", 413: "La solicitud supera el tamaño permitido",
        500: "No se pudo procesar la solicitud" }[status];
    res.status(status).json({ success: false, message });
});

module.exports = app;
