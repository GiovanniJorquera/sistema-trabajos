// Redirige al sistema formal de migraciones versionadas
const Migrator = require("./src/database/migrator");

console.log("--> Redirigiendo init-db al migrador versionado...");
const runner = new Migrator();
runner.run()
    .then(() => {
        console.log("Inicialización y migraciones completadas con éxito.");
        process.exit(0);
    })
    .catch(err => {
        console.error("Error al ejecutar migraciones:", err);
        process.exit(1);
    });
