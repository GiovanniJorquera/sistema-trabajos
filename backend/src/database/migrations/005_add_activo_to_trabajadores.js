module.exports = {
    version: "005_add_activo_to_trabajadores",
    description: "Agregar columna activo BOOLEAN DEFAULT TRUE a la tabla trabajadores si no existe",

    async up(connection) {
        const [cols] = await connection.query(`
            SHOW COLUMNS FROM trabajadores LIKE 'activo'
        `);

        if (cols.length === 0) {
            console.log("    - Agregando columna 'activo' a trabajadores...");
            await connection.query(`
                ALTER TABLE trabajadores
                ADD COLUMN activo BOOLEAN DEFAULT TRUE;
            `);
        } else {
            console.log("    - Columna 'activo' ya existe en trabajadores.");
        }
    }
};
