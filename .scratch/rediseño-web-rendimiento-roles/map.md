## Destination

Módulo de gestión de trabajos optimizado en frontend y backend con paginación server-side (25–50 registros) e índices SQL, diseño limpio y profesional en web-oficina con métricas y badges de estado, barra de filtros dinámicos (búsqueda global, tipo, resultado, cuadrilla), y soporte integral de roles (ADMIN, CONTADOR, TRABAJADOR) con panel administrativo de usuarios.

## Notes

- Dominio: Gestión operativa y técnica de cortes y reposiciones de gas (`GLOSSARY.md`).
- Habilidades a consultar: `codebase-design`, `domain-modeling`, `tdd`.
- Reglas fijas:
  - Preservar compatibilidad hacia atrás en `/api/trabajos` para la app Android.
  - Regla de clave única `(tipo, aviso)` inmutable.
  - No exponer hashes ni campos sensibles de usuarios.

## Decisions so far

<!-- the index: one line per closed ticket, enough to judge relevance, then zoom the link for the detail the ticket holds -->

- [Prototipo de interfaz limpia para gestión de trabajos](issues/01-prototipo-interfaz-web-oficina.md): Diseño híbrido consolidado con barra lateral fija de navegación y sesión (importación/cierre), banner de KPIs superiores interactivos de la variante A, tabla de operaciones limpia e inspector lateral de detalle de la variante B, con paginación de 50 registros por defecto.
- [Arquitectura de filtros unificados y paginación rápida](issues/02-arquitectura-filtros-y-paginacion.md): Integración de búsqueda libre por texto (aviso, cuenta, dirección, cuadrilla) en backend y frontend, reducción del lote por defecto a 50 registros y habilitación de consulta para rol CONTADOR.
- [Índices de base de datos MySQL para acelerar consultas de trabajos](issues/05-optimizacion-indices-mysql.md): Aplicación de la migración `006_optimize_trabajos_indexes` creando 6 índices compuestos y simples en `trabajos` para rangos de fecha, resultados/estados, cuadrillas, trabajadores, avisos y cuentas contrato.
- [Matriz de roles y permisos para Contador, Admin y Trabajador](issues/03-modelo-roles-y-permisos.md): Definición formal de la matriz RBAC que otorga a CONTADOR solo lectura de trabajos y cuadrillas (sin permisos de importación ni gestión de personal/usuarios) y reserva administración y altas exclusivamente para ADMIN.
- [Módulo de gestión y administración de usuarios](issues/04-modulo-gestion-usuarios.md): Implementación de endpoints seguros `/api/usuarios` en backend y módulo administrativo en `/usuarios` para altas, edición de perfiles (ADMIN, CONTADOR, TRABAJADOR), asociación de técnicos y activación/desactivación de cuentas.

## Not yet specified

- Exportador de datos contables y reportes operacionales a Excel/CSV específicos para el rol CONTADOR.
- Persistencia de preferencias de filtros en `localStorage` por usuario en la interfaz web.
- Indicadores en tiempo real o recarga automática periódica de trabajos pendientes.

## Out of scope

- Rediseño de pantallas o lógica interna de la aplicación móvil Android (`Android/ProyectoGas`).
- Integración con pasarelas de pago o facturación electrónica externa.
