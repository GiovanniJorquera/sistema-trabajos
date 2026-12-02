-- Aplicar sólo en un entorno autorizado con el esquema base vigente.
CREATE TABLE IF NOT EXISTS cuadrilla_lideres (
    cuadrilla_id INT NOT NULL PRIMARY KEY,
    trabajador_id INT NOT NULL UNIQUE,
    FOREIGN KEY (cuadrilla_id) REFERENCES cuadrillas(id) ON DELETE CASCADE,
    FOREIGN KEY (trabajador_id) REFERENCES trabajadores(id) ON DELETE CASCADE
);
