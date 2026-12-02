const express = require("express");
const cors = require("cors");

const healthRoutes = require("./routes/health.routes");
const personalRoutes = require("./routes/personal.routes");
const importRoutes = require("./routes/import.routes");
const authRoutes = require("./routes/auth.routes");
const trabajoRoutes = require("./routes/trabajo.routes");
const evidenciaRoutes = require("./routes/evidencia.routes");
const alertasRoutes = require("./routes/alertas.routes");

const administracionRoutes = require("./routes/administracion.routes");

const app = express();

app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

app.use("/api/health", healthRoutes);
app.use("/api", personalRoutes);
app.use("/api/importaciones", importRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/trabajos", trabajoRoutes);
app.use("/api/evidencias", evidenciaRoutes);
app.use("/api/alertas", alertasRoutes);
app.use("/api", administracionRoutes);

module.exports = app;
