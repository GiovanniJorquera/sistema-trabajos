module.exports = {
    version: "007_add_lider_to_cuadrillas",
    description: "Agregar columna lider_id con clave foránea a trabajadores en la tabla cuadrillas",

    async up(connection) {
        const [cols] = await connection.query(`
            SHOW COLUMNS FROM cuadrillas LIKE 'lider_id'
        `);

        if (cols.length === 0) {
            console.log("    - Agregando columna 'lider_id' a cuadrillas...");
            await connection.query(`
                ALTER TABLE cuadrillas
                ADD COLUMN lider_id INT NULL,
                ADD CONSTRAINT fk_cuadrillas_lider
                    FOREIGN KEY (lider_id) REFERENCES trabajadores(id)
                    ON DELETE SET NULL;
            `);
            console.log("    - Columna 'lider_id' y clave foránea agregadas correctamente.");
        } else {
            console.log("    - Columna 'lider_id' ya existe en cuadrillas.");
        }
    }
};
