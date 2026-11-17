module.exports = {
    version: "002_add_uk_tipo_aviso",
    description: "Deduplicar trabajos existentes y aplicar restricción UNIQUE KEY uk_tipo_aviso (tipo, aviso)",

    async up(connection) {
        // 1. Verificar si el índice único ya existe
        const [keys] = await connection.query(`
            SHOW KEYS FROM trabajos WHERE Key_name = 'uk_tipo_aviso'
        `);

        if (keys.length > 0) {
            console.log("    - El índice uk_tipo_aviso ya existe.");
            return;
        }

        // 2. Limpiar registros duplicados existentes manteniendo el ID más reciente
        console.log("    - Buscando y depurando registros duplicados por (tipo, aviso)...");
        const [result] = await connection.query(`
            DELETE FROM trabajos
            WHERE id IN (
                SELECT id FROM (
                    SELECT id, ROW_NUMBER() OVER (
                        PARTITION BY tipo, aviso
                        ORDER BY id DESC
                    ) AS rn
                    FROM trabajos
                ) AS ranked
                WHERE ranked.rn > 1
            )
        `);
        console.log(`    - Registros duplicados eliminados: ${result.affectedRows}`);

        // 3. Crear el índice único obligatorio según Regla 1 de Negocio
        console.log("    - Creando UNIQUE KEY uk_tipo_aviso (tipo, aviso)...");
        await connection.query(`
            ALTER TABLE trabajos
            ADD UNIQUE KEY uk_tipo_aviso (tipo, aviso);
        `);
    }
};
