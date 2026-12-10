# MySpace Backend

API REST educativa para evaluación de videos con rúbricas.

## Requisitos

- Node.js >= 20
- pnpm >= 9
- PostgreSQL >= 15
- ffmpeg (`brew install ffmpeg` / `apt install ffmpeg`)
- [deface](https://github.com/ORB-HD/deface) para difuminar caras en los videos: `pip install deface`
  (se puede desactivar en desarrollo con `FACE_BLUR_ENABLED="false"`)

## Setup

### 1. Instalar dependencias

```bash
pnpm install
```

### 2. Variables de entorno

```bash
cp .env.example .env
# Editar .env con tus valores
```

### 3. Generar cliente Prisma y correr migración

```bash
pnpm prisma:generate
pnpm prisma:migrate
```

> Cuando pregunte por el nombre de la migración, pon: `init`

### 4. Ejecutar seed (roles + admin inicial)

```bash
pnpm seed
```

### 5. Arrancar en desarrollo

```bash
pnpm start:dev
```

La API estará disponible en `http://localhost:3000/api`

## Endpoints principales

| Método | Ruta | Rol | Descripción |
|--------|------|-----|-------------|
| POST | /api/auth/login | Público | Login |
| POST | /api/auth/refresh | Autenticado | Renovar tokens |
| POST | /api/auth/logout | Autenticado | Logout |
| GET | /api/roles | Admin | Listar roles |
| POST | /api/users | Admin | Crear usuario |
| GET | /api/users | Admin | Listar usuarios |
| GET | /api/users/:id | Admin | Ver usuario |
| PATCH | /api/users/:id | Admin | Editar usuario |
| DELETE | /api/users/:id | Admin | Eliminar usuario |
| POST | /api/courses | Admin | Crear curso |
| GET | /api/courses | Todos | Listar cursos (filtrado por rol) |
| GET | /api/courses/:id | Todos | Ver curso |
| PATCH | /api/courses/:id | Admin | Editar curso |
| DELETE | /api/courses/:id | Admin | Eliminar curso |
| POST | /api/courses/:id/students | Admin | Asignar estudiantes |
| POST | /api/rubrics | Teacher | Crear rúbrica |
| GET | /api/rubrics | Teacher | Listar mis rúbricas |
| GET | /api/rubrics/:id | Teacher | Ver rúbrica |
| PATCH | /api/rubrics/:id | Teacher | Editar rúbrica |
| DELETE | /api/rubrics/:id | Teacher | Eliminar rúbrica |
| POST | /api/homeworks | Teacher | Crear tarea |
| GET | /api/homeworks?courseId= | Teacher/Admin | Listar tareas (filtro opcional por curso) |
| GET | /api/homeworks/:id | Teacher/Admin | Ver tarea |
| PATCH | /api/homeworks/:id | Teacher | Editar tarea |
| DELETE | /api/homeworks/:id | Teacher | Eliminar tarea |
| POST | /api/homeworks/:id/submissions/bulk | Teacher | Subir hasta 15 videos etiquetados con estudiantes (multipart) |
| GET | /api/submissions?homeworkId= | Teacher/Admin | Listar entregas |
| GET | /api/submissions/:id | Teacher/Admin | Ver entrega |
| DELETE | /api/submissions/:id | Teacher | Eliminar entrega (libera a sus estudiantes) |
| POST | /api/submissions/:id/retry-ai | Teacher | Reintentar evaluación con IA |
| POST | /api/submissions/:id/start-review | Teacher | Iniciar/reanudar revisión (arranca el cronómetro) |
| POST | /api/submissions/:id/pause-review | Teacher | Pausar revisión (suma la sesión a `review_duration_seconds`) |
| PATCH | /api/submissions/:id/review | Teacher | Confirmar notas |

### Tiempos medidos

- `submission.video_duration_seconds`: duración del video, leída por el navegador al seleccionarlo
  y enviada en `assignments[i].durationSeconds`.
- `submission.review_duration_seconds`: segundos que el docente tuvo la revisión abierta
  (revisando/modificando la evaluación IA) hasta publicar la nota. Se acumula entre sesiones:
  `start-review` abre una sesión (`review_active_since`), `pause-review` la cierra y suma sus segundos,
  y `PATCH review` suma la sesión en curso y congela el valor. Las correcciones posteriores a la
  primera publicación no lo modifican.

### Entregas subidas por el docente

Los estudiantes **no inician sesión** (no tienen email ni contraseña; solo nombre y un código opcional).
El docente entra a Curso → Tarea y sube hasta 15 videos por tanda con
`POST /api/homeworks/:id/submissions/bulk` (`multipart/form-data`):

- `files`: los videos (máx. 15, 50 MB c/u, `video/*`).
- `assignments`: JSON con un elemento por archivo, en el mismo orden:
  `[{ "studentIds": ["<uuid>"], "videoCode": 1 }, { "studentIds": ["<uuid>", "<uuid>"] }]`.
  Un video con varios estudiantes es una entrega grupal. `videoCode` (opcional) es un entero ≥ 1
  ingresado por el docente; no puede repetirse dentro de la misma tarea.

Reglas: todos los estudiantes deben estar matriculados en el curso y cada estudiante puede tener
**una sola entrega por tarea** (índice único `submission_student(homework_id, student_id)`).

La respuesta es inmediata: cada entrega queda en `status: "processing"` y en segundo plano se
difuminan las caras, se sube el video a Supabase (`ready`) y se evalúa con IA. Si algo falla queda
en `failed` con `processingError`; el docente la elimina y vuelve a subirla.
