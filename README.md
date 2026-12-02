# SENA Gestión — Sistema CRUD Académico

Aplicación web cliente-servidor para la gestión académica de **Programas, Aprendices, Instructores, Cursos, Matrículas y Calificaciones**, construida con HTML, CSS y JavaScript puro en el frontend y conectada a una API REST con **JSON Server**.

Incluye retroalimentación visual dinámica según el código HTTP devuelto por el servidor (`200 OK`, `201 Created`, `404 Not Found`, etc.), simulación segura de errores `404` y un módulo de **Logs de Actividad** que registra automáticamente todas las operaciones.

---

## Estructura del proyecto

```text
SENA gestión/
├── docs/                     # Carpeta para capturas de pantalla y evidencias
├── Frontend/                 # Capa de cliente (HTML, CSS y JS modular)
│   ├── index.html            # Panel General (Dashboard)
│   ├── css/
│   │   └── styles.css        # Estilos globales de la interfaz
│   ├── Modules/              # Vistas HTML de los módulos del sistema
│   │   ├── programas.html    # Módulo CRUD de Programas
│   │   ├── aprendices.html   # Módulo CRUD de Aprendices
│   │   ├── instructores.html # Módulo CRUD de Instructores
│   │   ├── cursos.html       # Módulo CRUD de Cursos
│   │   ├── matriculas.html   # Módulo CRUD de Matrículas
│   │   ├── calificaciones.html # Módulo CRUD de Calificaciones
│   │   └── logs.html         # Historial automático de Logs de Actividad
│   └── js/                   # Arquitectura JavaScript modular
│       ├── config.js         # Constantes globales (API_BASE, códigos HTTP)
│       ├── api.js            # Capa HTTP REST (fetch, ApiError, CRUD)
│       ├── logger.js         # Logs automáticos (/logs + localStorage)
│       ├── ui.js             # Helpers UI, toasts, modal, barra HTTP, sidebar
│       ├── entities.js       # Configuración de las 6 entidades académicas
│       ├── validators.js     # Contadores de caracteres, reglas e integridad referencial
│       ├── crud.js           # Controlador genérico CRUD y buscador 200/404
│       ├── dashboard.js      # Controlador del Panel General
│       ├── logs-page.js      # Controlador de la vista de Logs de Actividad
│       └── main.js           # Punto de entrada (auto-inicialización por página)
├── server/                   # Capa de servidor (API REST con JSON Server)
│   ├── message.json          # Base de datos JSON (colecciones y logs)
│   └── package.json          # Dependencias del servidor (json-server)
└── README.md
```

---

## Características del servidor (JSON Server)

El backend se ejecuta sobre **Node.js** utilizando `json-server` (`^1.0.0-beta.15`), el cual expone automáticamente una API REST completa a partir del archivo [`server/message.json`](server/message.json).

- **URL base por defecto:** `http://localhost:3000`
- **Formato de intercambio:** `application/json` (UTF-8)
- **CORS habilitado:** permite peticiones directas desde el navegador (`Frontend/*.html` o Live Server).
- **Persistencia automática:** cada operación de escritura (`POST`, `PATCH`, `DELETE`) se guarda inmediatamente en `server/message.json`.
- **Registros en consola en tiempo real:** imprime cada petición recibida con su método HTTP, ruta, código de estado y tiempo de respuesta.

### Endpoints disponibles

| Recurso | Endpoint | Descripción |
| :--- | :--- | :--- |
| Programas | `/programas` | Catálogo de programas de formación |
| Aprendices | `/aprendices` | Registro de aprendices y datos de contacto |
| Instructores | `/instructores` | Docentes y especialidades |
| Cursos | `/cursos` | Oferta de cursos asociados a instructores |
| Matrículas | `/matriculas` | Inscripciones de aprendices en cursos |
| Calificaciones | `/calificaciones` | Notas y observaciones por matrícula |
| Logs de Actividad | `/logs` | Registro automático de operaciones del sistema |

### Métodos HTTP y códigos de respuesta

| Operación | Método | Ejemplo de ruta | Código HTTP esperado |
| :--- | :---: | :--- | :--- |
| Consultar colección / Buscar | `GET` | `/programas` | `200 OK` |
| Consultar registro por ID | `GET` | `/instructores/1` | `200 OK` |
| Recurso o búsqueda no encontrada | `GET` | `/instructores/recurso-inexistente-404` | `404 Not Found` |
| Registrar nuevo dato | `POST` | `/aprendices` | `201 Created` |
| Actualizar registro existente | `PATCH` | `/cursos/1` | `200 OK` |
| Eliminar registro | `DELETE` | `/matriculas/1` | `200 OK` / `204 No Content` |

---

## Requisitos previos

- **Node.js** v18 o superior (incluye `npm` y `npx`).
- Un navegador web moderno (Chrome, Edge, Firefox, etc.).
- Opcional: extensión **Live Server** en VS Code para servir la carpeta `Frontend/`.

Puedes verificar tu instalación ejecutando en la terminal:

```bash
node -v
npm -v
```

---

## Cómo levantar el servidor y ejecutar la aplicación

### 1. Instalar dependencias del servidor

Abre una terminal en la raíz del proyecto, entra a la carpeta `server` e instala las dependencias:

```bash
cd server
npm install
```

### 2. Iniciar JSON Server

Dentro de la carpeta `server`, ejecuta:

```bash
npx json-server message.json
```

> Si necesitas especificar el puerto explícitamente:
> ```bash
> npx json-server message.json --port 3000
> ```

Al iniciar correctamente, verás en la consola el listado de endpoints activos sobre `http://localhost:3000`:

```text
JSON Server started on PORT :3000
Press CTRL-C to stop
Watching message.json...

Endpoints:
http://localhost:3000/programas
http://localhost:3000/aprendices
http://localhost:3000/instructores
http://localhost:3000/cursos
http://localhost:3000/matriculas
http://localhost:3000/calificaciones
http://localhost:3000/logs
```

> **Importante:** Mantén esta terminal abierta mientras usas la aplicación para que el servidor siga activo y puedas observar los registros de actividad (logs) en tiempo real.

### 3. Abrir la capa de cliente en el navegador

Tienes dos opciones:

- **Opción A (recomendada con VS Code):** Haz clic derecho sobre `Frontend/index.html` y selecciona **Open with Live Server**.
- **Opción B (directa):** Abre el archivo `Frontend/index.html` directamente con doble clic en tu navegador.

En la parte inferior izquierda del menú lateral verás el indicador en verde **`JSON Server conectado`** cuando la comunicación con `http://localhost:3000` esté activa.

---

## Funcionalidades destacadas de la interfaz

- **Retroalimentación visual HTTP dinámica:** Cada consulta (`GET`, `POST`, `PATCH`, `DELETE`) actualiza la barra de estado HTTP y muestra una notificación *toast* con el método, el código HTTP real devuelto por el servidor (`200 OK`, `201 Created`, `404 Not Found`, etc.), el endpoint y la hora exacta.
- **Botón `Simular 404`:** Disponible en la barra HTTP de todos los módulos para ejecutar una petición `GET` segura hacia un recurso inexistente (`/<modulo>/recurso-inexistente-404`) y evidenciar un `404 Not Found` real sin alterar datos ni bloquear el servidor.
- **Logs automáticos de actividad (`Frontend/Modules/logs.html`):** Registra automáticamente todas las operaciones realizadas en los módulos, con contadores por serie HTTP (`2xx`, `4xx`, `5xx`), filtros por método/módulo/estado, exportación a JSON y sincronización con `/logs`.

---

## Evidencia de ejecución simultánea (Cliente en navegador + Consola del servidor)

> **Instrucciones para adjuntar tus capturas:**
> 1. Organiza tu pantalla en **vista dividida**: a un lado el **navegador** con la aplicación abierta y al otro la **terminal** ejecutando `npx json-server message.json`.
> 2. Guarda cada captura dentro de la carpeta `docs/` respetando los nombres sugeridos abajo (o actualiza las rutas en los enlaces Markdown).

### 1. Inicio del servidor y consulta inicial (`GET` → `200 OK`)

Evidencia del arranque de JSON Server en la terminal y la carga inicial del Panel General o un módulo CRUD mostrando la respuesta `GET · 200 OK` en la interfaz y las peticiones `GET` en la consola.

![Evidencia GET 200 OK - Cliente y Consola](docs/evidencia-get-200.png)

---

### 2. Registro de un nuevo dato (`POST` → `201 Created`)

Evidencia de la creación de un registro desde el formulario mostrando el mensaje dinámico `POST · 201 Created` en el navegador y el log `POST /<entidad> 201` en la consola del servidor.

![Evidencia POST 201 Created - Cliente y Consola](docs/evidencia-post-201.png)

---

### 3. Actualización de un registro (`PATCH` → `200 OK`)

Evidencia de la edición de un registro existente reflejando `PATCH · 200 OK` en la capa de cliente junto con la solicitud `PATCH /<entidad>/<id> 200` en la terminal.

![Evidencia PATCH 200 OK - Cliente y Consola](docs/evidencia-patch-200.png)

---

### 4. Eliminación de un registro (`DELETE` → `200 OK`)

Evidencia de la eliminación confirmada desde la tabla mostrando `DELETE · 200 OK` en la interfaz y el registro correspondiente en la consola del servidor.

![Evidencia DELETE 200 OK - Cliente y Consola](docs/evidencia-delete-200.png)

---

### 5. Manejo de serie 400 — Búsqueda sin resultados o botón `Simular 404` (`GET` → `404 Not Found`)

Evidencia de una consulta a un recurso inexistente (mediante el buscador o el botón **Simular 404**) mostrando `GET · 404 Not Found` en el navegador sin bloquear el servidor y el código `404` registrado en la consola.

![Evidencia GET 404 Not Found - Cliente y Consola](docs/evidencia-error-404.png)

---

### 6. Módulo de Logs de Actividad y registros del servidor

Evidencia simultánea de la vista **Logs de Actividad** (`Frontend/Modules/logs.html`) mostrando el historial consolidado de operaciones junto con la traza de peticiones en la consola de JSON Server.

![Evidencia Logs de Actividad - Cliente y Consola](docs/evidencia-logs-actividad.png)
