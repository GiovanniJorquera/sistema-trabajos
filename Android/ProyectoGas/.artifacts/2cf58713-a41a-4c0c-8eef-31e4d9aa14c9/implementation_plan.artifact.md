# Plan de Implementación: Proyecto Gas (Versión 1 - Consulta y Autenticación)

Desarrollo de la primera versión de la aplicación Android en Kotlin y Jetpack Compose para trabajadores de campo, conectada al backend Node.js + Express mediante JWT.

## User Review Required

> [!IMPORTANT]
> **URL Base del Backend:** Para emulador Android se usará `http://10.0.2.2:3000/`. Si se prueba en un dispositivo físico, se requerirá configurar la IP local del computador (ej. `http://192.168.x.x:3000/`).

> [!NOTE]
> **Alcance de Versión 1:** La aplicación será estrictamente de consulta y autenticación. No se incluirán operaciones de modificación (escritura/actualización de estado de trabajos) en esta primera entrega.

## Open Questions

- ¿Existe alguna ruta o endpoint específico en el backend para el login (ej. `/api/auth/login`) y para la obtención de trabajos (ej. `/api/trabajos`)? Asumiremos estándares REST comunes (`/api/auth/login` y `/api/trabajos`), pero podemos ajustarlos según la API existente.

## Proposed Changes

### Arquitectura y Paquetes
Se establecerá la estructura de paquetes recomendada:
- `com.example.proyectogas.model`: Modelos de datos (LoginRequest, LoginResponse, Trabajo, Usuario, etc.)
- `com.example.proyectogas.network`: Interfaces Retrofit, cliente HTTP con interceptor de JWT y ApiClient.
- `com.example.proyectogas.data`: Repositorios y almacenamiento seguro de token (DataStore / SharedPreferences).
- `com.example.proyectogas.ui`: Pantallas en Jetpack Compose (Login, Resumen/Home, Lista de Trabajos, Detalle) y ViewModels.
- `com.example.proyectogas.navigation`: Configuración de navegación (`NavHost`).

### Componente de Red y Modelos
#### [NEW] [AuthApiService.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/network/AuthApiService.kt)
- Definición de endpoints para autenticación (`/api/auth/login`).
#### [NEW] [TrabajosApiService.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/network/TrabajosApiService.kt)
- Definición de endpoints para consulta de trabajos (`/api/trabajos`).
#### [NEW] [RetrofitClient.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/network/RetrofitClient.kt)
- Configuración de Retrofit con Gson y AuthInterceptor para inyectar el token JWT en las peticiones.
#### [NEW] [Models.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/model/Models.kt)
- Clases de datos para solicitudes y respuestas del backend (LoginRequest, LoginResponse, Trabajo, etc.).

### Almacenamiento y Repositorios
#### [NEW] [AuthRepository.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/data/AuthRepository.kt)
- Gestión de sesión, llamadas al login y almacenamiento del JWT mediante DataStore.
#### [NEW] [TrabajosRepository.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/data/TrabajosRepository.kt)
- Obtención y filtrado local/remoto de trabajos asignados al trabajador.

### Interfaz de Usuario y Navegación (Jetpack Compose)
#### [NEW] [AppNavigation.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/navigation/AppNavigation.kt)
- Grafo de navegación entre pantallas.
#### [NEW] [LoginScreen.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/ui/login/LoginScreen.kt)
- Pantalla de inicio de sesión con campos de usuario/contraseña y validación.
#### [NEW] [HomeScreen.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/ui/home/HomeScreen.kt)
- Pantalla de resumen (nombre del trabajador, trabajos pendientes, accesos rápidos a cortes, reposiciones, fallidas y fecha).
#### [NEW] [TrabajosListScreen.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/ui/trabajos/TrabajosListScreen.kt)
- Pantalla de listado de trabajos con buscador y filtros por tipo y estado.
#### [NEW] [TrabajoDetailScreen.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/ui/detail/TrabajoDetailScreen.kt)
- Pantalla de detalle completo del trabajo seleccionado.
#### [MODIFY] [MainActivity.kt](file:///C:/Users/Giova/AndroidStudioProjects/ProyectoGas/app/src/main/java/com/example/proyectogas/MainActivity.kt)
- Punto de entrada que inicializa el tema y el grafo de navegación.

## Verification Plan

### Automated Tests
- Compilación y sincronización exitosa de Gradle (`app:assembleDebug`).
- Pruebas unitarias de ViewModels y Repositorios.

### Manual Verification
- Ejecución en emulador Android Studio (API 26 o superior).
- Verificación de conexión con el backend local (`http://10.0.2.2:3000/`).
- Pruebas de flujo completo: Login exitoso -> Pantalla de resumen -> Listado de trabajos con filtros -> Detalle del trabajo -> Cierre de sesión.
