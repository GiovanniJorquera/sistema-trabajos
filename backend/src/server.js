require("dotenv").config();

const express = require("express");
const cors = require("cors");

const healthRoutes = require("./routes/health.routes");
const personalRoutes = require("./routes/personal.routes");
const importRoutes = require("./routes/import.routes");
const authRoutes = require("./routes/auth.routes");
const trabajoRoutes = require("./routes/trabajo.routes");

const app = express();

app.use(cors({
    origin: "*",
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"]
}));
app.use(express.json({ limit: "100mb" }));
app.use(express.urlencoded({ limit: "100mb", extended: true }));

app.use("/api/health", healthRoutes);
app.use("/api", personalRoutes);
app.use("/api/importaciones", importRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/trabajos", trabajoRoutes);

const PORT = process.env.PORT || 3000;

// Correcto (escucha conexiones externas y de la red local)
app.listen(3000, '0.0.0.0', () => {
    console.log('Servidor corriendo en puerto 3000');
});