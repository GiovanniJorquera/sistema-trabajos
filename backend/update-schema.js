// Redirige al sistema formal de migraciones versionadas
const Migrator = require("./src/database/migrator");

console.log("--> Redirigiendo update-schema al migrador versionado...");
const runner = new Migrator();
runner.run()
    .then(() => {
        console.log("Esquema actualizado correctamente mediante migraciones.");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error al actualizar esquema:", err);
        process.exit(1);
    });
