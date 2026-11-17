const express = require("express");
const cors = require("cors");

const healthRoutes = require("./routes/health.routes");
const personalRoutes = require("./routes/personal.routes");
const importRoutes = require("./routes/import.routes");
const authRoutes = require("./routes/auth.routes");
const trabajoRoutes = require("./routes/trabajo.routes");
const usuarioRoutes = require("./routes/usuario.routes");
const catalogoRoutes = require("./routes/catalogo.routes");

const app = express();

// --------------- Middleware ---------------
app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

// --------------- Routes ---------------
app.use("/api/health", healthRoutes);
app.use("/api", personalRoutes);
app.use("/api/importaciones", importRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/trabajos", trabajoRoutes);
app.use("/api/usuarios", usuarioRoutes);
app.use("/api/catalogos", catalogoRoutes);

// --------------- Global error handler ---------------
app.use((err, req, res, _next) => {
    console.error("Error no controlado:", err);
    res.status(err.status || 500).json({
        error: err.message || "Error interno del servidor"
    });
});

module.exports = app;
