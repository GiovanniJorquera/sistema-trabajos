# Matriz de roles y permisos para Contador, Admin y Trabajador

Type: grilling
Status: resolved

## Question

¿Cuáles son exactamente las rutas de backend, endpoints de API y vistas de frontend accesibles para el rol CONTADOR, en contraste con ADMINISTRADOR y TRABAJADOR, garantizando el principio de menor privilegio?

## Answer

Se estableció formalmente la siguiente matriz de control de acceso basada en roles (RBAC):

### 1. Endpoints de API (Backend)
| Recurso / Endpoint | Método | ADMIN | CONTADOR | TRABAJADOR |
| :--- | :--- | :---: | :---: | :---: |
| `/api/auth/login` | POST | Permitido | Permitido | Permitido |
| `/api/trabajos` | GET | Lectura total | Lectura total (solo lectura) | Solo sus órdenes asignadas |
| `/api/import/excel` | POST | Permitido | 403 Prohibido | 403 Prohibido |
| `/api/import/historial`| GET | Permitido | 403 Prohibido | 403 Prohibido |
| `/api/personal/cuadrillas` | GET | Permitido | Permitido | 403 Prohibido |
| `/api/personal/cuadrillas` | POST | Permitido | 403 Prohibido | 403 Prohibido |
| `/api/personal/trabajadores` | GET | Permitido | Permitido | 403 Prohibido |
| `/api/personal/trabajadores` | POST | Permitido | 403 Prohibido | 403 Prohibido |
| `/api/usuarios` (CRUD) | GET/POST/PUT | Permitido | 403 Prohibido | 403 Prohibido |

### 2. Vistas y Navegación (Frontend Web Oficina)
- **`ADMIN`**: Acceso completo a `/trabajos`, `/importar` y `/usuarios`. Barra lateral con todos los accesos visibles.
- **`CONTADOR`**: Acceso a `/trabajos` con filtros completos, tarjetas de métricas y consulta de detalle. Enlaces `/importar` y `/usuarios` ocultos y protegidos con guardias de ruta.
- **`TRABAJADOR`**: Uso primario en aplicación Android. Si ingresa a la web, consulta únicamente los trabajos vinculados a su ID de trabajador.
