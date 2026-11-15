const mysql = require("mysql2/promise");
const fs = require("fs");
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

/**
 * Migration Runner for Sistema Trabajos.
 * Guarantees atomic, sequenced, tracked execution of schema migrations.
 */
class Migrator {
    constructor() {
        this.migrationsDir = path.join(__dirname, "migrations");
    }

    async getConnection() {
        return await mysql.createConnection({
            host: process.env.DB_HOST,
            port: Number(process.env.DB_PORT || 3306),
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            database: process.env.DB_NAME,
            ssl: process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
            multipleStatements: true
        });
    }

    async ensureMigrationsTable(connection) {
        await connection.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                id INT AUTO_INCREMENT PRIMARY KEY,
                version VARCHAR(100) NOT NULL UNIQUE,
                description VARCHAR(255) NOT NULL,
                applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            ) ENGINE=InnoDB;
        `);
    }

    async getAppliedMigrations(connection) {
        const [rows] = await connection.query(
            "SELECT version FROM schema_migrations ORDER BY id ASC"
        );
        return new Set(rows.map(r => r.version));
    }

    getMigrationFiles() {
        if (!fs.existsSync(this.migrationsDir)) {
            return [];
        }
        return fs.readdirSync(this.migrationsDir)
            .filter(file => file.endsWith(".js"))
            .sort();
    }

    async run() {
        console.log("=== Iniciando Ejecución de Migraciones ===");
        let connection;
        try {
            connection = await this.getConnection();
            await this.ensureMigrationsTable(connection);
            const applied = await this.getAppliedMigrations(connection);
            const files = this.getMigrationFiles();

            let pendingCount = 0;

            for (const file of files) {
                const migrationPath = path.join(this.migrationsDir, file);
                const migration = require(migrationPath);
                const version = migration.version || path.basename(file, ".js");

                if (applied.has(version)) {
                    continue;
                }

                pendingCount++;
                console.log(`--> Aplicando migración: [${version}] - ${migration.description || "Sin descripción"}`);
                const startTime = Date.now();

                await connection.beginTransaction();
                try {
                    await migration.up(connection);
                    await connection.query(
                        "INSERT INTO schema_migrations (version, description) VALUES (?, ?)",
                        [version, migration.description || file]
                    );
                    await connection.commit();
                    console.log(`    ✓ Migración [${version}] completada exitosamente (${Date.now() - startTime}ms)`);
                } catch (err) {
                    await connection.rollback();
                    console.error(`    ✗ Error en migración [${version}]:`, err.message);
                    throw err;
                }
            }

            if (pendingCount === 0) {
                console.log("✓ Base de datos al día. No hay migraciones pendientes.");
            } else {
                console.log(`✓ Se aplicaron ${pendingCount} migración(es) correctamente.`);
            }

        } finally {
            if (connection) {
                await connection.end();
            }
        }
    }
}

// Permitir ejecución directa por CLI (node src/database/migrator.js)
if (require.main === module) {
    const runner = new Migrator();
    runner.run()
        .then(() => {
            console.log("=== Migraciones finalizadas ===");
            process.exit(0);
        })
        .catch(err => {
            console.error("=== Error crítico en migraciones ===", err);
            process.exit(1);
        });
}

module.exports = Migrator;
