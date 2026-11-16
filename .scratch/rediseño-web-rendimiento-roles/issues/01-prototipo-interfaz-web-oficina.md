# Prototipo de interfaz limpia para gestión de trabajos

Type: prototype
Status: resolved

## Question

¿Cuál debe ser la disposición exacta de los componentes en la vista de oficina (`web-oficina` - KPIs superiores, barra de filtros compacta, tabla estilizada y paginador limpio) para lograr un look despejado y profesional manteniendo alta densidad de información operativa?

## Answer

Se validó e implementó un diseño híbrido consolidado:
1. **Barra Lateral Fija (Sidebar)**: Alberga la marca, avatar y perfil del usuario, enlaces de navegación (`Trabajos en Terreno`, `Importar Excel` condicional por rol) y botón de cierre de sesión en el pie.
2. **Banner de KPIs Superiores (Variante A)**: Tarjetas interactivas con conteos de Total, Pendientes, Cortes, Reposiciones y Fallidas, que filtran la tabla al hacer clic en ellas.
3. **Barra de Herramientas Compacta**: Buscador instantáneo de texto libre y selectores de fecha/cuadrilla.
4. **Tabla Maestra + Inspector Lateral de Detalle (Variante B)**: La tabla permite seleccionar cualquier fila y abre de inmediato un panel deslizante a la derecha con todos los datos operativos y del cliente (aviso, contrato, dirección, cuadrilla, estado) sin recargar ni salir de la vista.
5. **Paginación Ágil**: Configurada por defecto a 50 filas por página (con opciones 25, 50, 100) para un renderizado y tiempo de respuesta óptimo.
