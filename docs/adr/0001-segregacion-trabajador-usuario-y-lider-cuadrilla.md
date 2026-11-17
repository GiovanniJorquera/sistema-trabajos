# Segregación de Trabajador vs Usuario y Líder de Cuadrilla

Separamos la entidad física del personal en terreno (`trabajadores`) de la cuenta de autenticación (`usuarios`). Los roles del sistema (`ADMIN`, `CONTADOR`, `TRABAJADOR`, `OFICINA`) se asignan exclusivamente a la cuenta en `usuarios` vinculada mediante la clave foránea `usuarios.trabajador_id`. Cada cuadrilla modela a su responsable operativo mediante una clave foránea `cuadrillas.lider_id` referenciando a `trabajadores(id)`.

## Contexto y Decisiones

1. **Trabajador vs Cuenta**: No todos los trabajadores físicos requieren acceso directo al sistema; solo aquellos con rol `TRABAJADOR` que interactúan con la aplicación móvil. La gestión de roles vive en `usuarios` para no mezclar la logística operativa con la seguridad y autenticación.
2. **Rol único**: Cada cuenta de usuario posee un único rol (`VARCHAR(50)`), evitando la sobreingeniería de tablas intermedias de permisos para el modelo operativo actual.
3. **Líder de Cuadrilla**: Se agrega `lider_id` en la tabla `cuadrillas` con restricción de integridad referencial (`FOREIGN KEY REFERENCES trabajadores(id) ON DELETE SET NULL`), garantizando que una cuadrilla tenga a lo más un único trabajador a cargo.
