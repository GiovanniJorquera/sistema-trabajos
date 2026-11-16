module.exports = {
    version: "006_optimize_trabajos_indexes",
    description: "Crear índices optimizados en tabla trabajos para acelerar filtros de fecha, estado, cuadrilla y búsqueda",

    async up(connection) {
        const [existingKeys] = await connection.query(`
            SHOW KEYS FROM trabajos
        `);
        const existingKeyNames = new Set(existingKeys.map(k => k.Key_name));

        const indicesACrear = [
            {
                name: "idx_trabajos_fecha_hora",
                columns: "(fecha, hora)",
                description: "Filtros por rango de fechas y ordenamiento cronológico"
            },
            {
                name: "idx_trabajos_resultado_tipo_fecha",
                columns: "(resultado, tipo, fecha)",
                description: "Vistas y métricas por resultado (COMPLETADO, FALLIDO, PENDIENTE) y tipo de orden"
            },
            {
                name: "idx_trabajos_cuadrilla_fecha",
                columns: "(cuadrilla_id, fecha)",
                description: "Consultas de trabajos por cuadrilla operativa y fecha"
            },
            {
                name: "idx_trabajos_trabajador_fecha",
                columns: "(trabajador_id, fecha)",
                description: "Consultas de trabajos asignados al trabajador en app móvil"
            },
            {
                name: "idx_trabajos_cuenta_contrato",
                columns: "(cuenta_contrato)",
                description: "Búsqueda directa por número de cuenta contrato"
            },
            {
                name: "idx_trabajos_aviso",
                columns: "(aviso)",
                description: "Búsqueda directa por número de aviso"
            }
        ];

        for (const idx of indicesACrear) {
            if (!existingKeyNames.has(idx.name)) {
                console.log(`    - Creando índice ${idx.name} en trabajos: ${idx.columns} (${idx.description})...`);
                await connection.query(`
                    ALTER TABLE trabajos
                    ADD INDEX ${idx.name} ${idx.columns};
                `);
            } else {
                console.log(`    - El índice ${idx.name} ya existe en trabajos.`);
            }
        }
    }
};
