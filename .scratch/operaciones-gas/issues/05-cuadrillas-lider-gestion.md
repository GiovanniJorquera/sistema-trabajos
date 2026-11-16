# Gestión de Cuadrillas con Jefe de Cuadrilla (Líder) y Miembros

Type: prototype
Status: resolved
Blocked by: 

## Question

¿Cómo debe estructurarse la interfaz y los endpoints de Cuadrillas para:
1. Crear y editar cuadrillas permitiendo asignar su nombre y seleccionar a un trabajador como Jefe/Líder de Cuadrilla (`lider_id`).
2. Asignar qué trabajadores técnicos forman parte de cada cuadrilla activa.
3. Exponer en la API el nombre y datos del Jefe de Cuadrilla para que se muestre prominentemente con el formato `Cuadrilla X (Líder: Nombre Líder)` tanto en la tabla de Trabajos, el Inspector lateral de detalle y la aplicación móvil Android?

## Answer

1. **Modelo de Datos y Endpoints API Implementados:**
   - Se extendió `personal.repository.js` y `personal.routes.js`:
     - `GET /api/personal/cuadrillas`: Retorna `id`, `nombre`, `activa`, `lider_id`, `lider_nombre`, `lider_rut` y `total_trabajadores`.
     - `POST /api/personal/cuadrillas`: Soporta `nombre` y `lider_id` opcional.
     - `PUT /api/personal/cuadrillas/:id`: Permite actualizar nombre, estado `activa` y designar/cambiar el `lider_id`.
     - `PUT /api/personal/trabajadores/:id/cuadrilla`: Permite mover o asignar trabajadores técnicos a una cuadrilla.
   - En `trabajo.repository.js`: Se integró el join con `trabajadores tr_lider ON c.lider_id = tr_lider.id`, inyectando `cuadrilla_lider_id` y `cuadrilla_lider_nombre` en cada trabajo.

2. **Visualización en la Plataforma Web (Apple HIG):**
   - En la tabla de Trabajos: La celda de Cuadrilla muestra una pastilla de cuadrilla con una sublínea destacada con corona: `👑 [Nombre Líder]`.
   - En el Inspector Lateral: Se añadió la fila dedicada *"Jefe de Cuadrilla: 👑 [Nombre Líder]"* con estilo ámbar destacado dentro del bloque de Operativa de Campo.

3. **Consecuencias Arquitecturales:**
   - Los trabajos se asignan a nivel de `Cuadrilla`, asegurando que la app móvil y la oficina siempre identifiquen al Jefe/Líder responsable directo del vehículo y las herramientas.
   - Desbloquea el ticket `01-asignacion-despacho-ui.md`.
