const db = require('../src/config/database');

async function inspect() {
    try {
        const [usuarios] = await db.query(`
            SELECT 
              u.id as usuario_id,
              u.nombre_usuario,
              u.rol,
              u.trabajador_id,
              t.nombre as trabajador_nombre,
              t.cuadrilla_id as t_cuadrilla_id,
              c.id as c_id,
              c.nombre as cuadrilla_nombre,
              c.activa as cuadrilla_activa,
              c.lider_id
            FROM usuarios u
            LEFT JOIN trabajadores t ON t.id = u.trabajador_id
            LEFT JOIN cuadrillas c ON c.id = t.cuadrilla_id
            WHERE u.nombre_usuario IN ('trabajador@gas.cl', 'tecnico@prueba.cl')
        `);
        console.log('=== USUARIOS Y SUS CUADRILLAS ===');
        console.table(usuarios);

        const [cuadrillas] = await db.query('SELECT id, nombre, codigo, activa, lider_id FROM cuadrillas LIMIT 10');
        console.log('=== CUADRILLAS EN DB ===');
        console.table(cuadrillas);

        const [trabajadores] = await db.query('SELECT id, nombre, rut, cuadrilla_id, activo FROM trabajadores WHERE id IN (49, 76)');
        console.log('=== TRABAJADORES 49 Y 76 ===');
        console.table(trabajadores);

        process.exit(0);
    } catch (e) {
        console.error(e);
        process.exit(1);
    }
}

inspect();
