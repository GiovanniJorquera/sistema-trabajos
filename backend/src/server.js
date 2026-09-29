require("dotenv").config();

const express = require("express");
const cors = require("cors");

const healthRoutes = require("./routes/health.routes");
const personalRoutes = require("./routes/personal.routes");
const importRoutes = require("./routes/import.routes");
const authRoutes = require("./routes/auth.routes");
const trabajoRoutes = require("./routes/trabajo.routes");

const app = express();

app.use(cors());
app.use(express.json());
    
app.use("/api/health", healthRoutes);
app.use("/api", personalRoutes);
app.use("/api/importaciones", importRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/trabajos", trabajoRoutes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor ejecutándose en puerto ${PORT}`);
});